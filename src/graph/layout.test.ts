import { buildGraph, type Graph } from './build';
import { boundsOf, fitToScreen, stretchToScreen, type Size } from './fit';
import { labItems } from './fixtures';
import { HUB_TABLE, labelPriority, specOf, type HubTable } from './hubs';
import { chooseLabels, type LabelCandidate } from './labels';
import { layoutGraph, SLICE_MS, startLayout, type Positions } from './layout';
import { emphasiseHub } from './pick';

const SIZES = [10, 100, 1000, 10000];
const SCREEN: Size = { width: 390, height: 700 };
const MARGIN = 40;

const graphs = new Map<number, Graph>();
const graphOf = (count: number) => {
  if (!graphs.has(count)) graphs.set(count, buildGraph(labItems(count)));
  return graphs.get(count)!;
};
const laidOut = new Map<number, Positions>();
const positionsOf = (count: number) => {
  if (!laidOut.has(count)) laidOut.set(count, layoutGraph(graphOf(count)));
  return laidOut.get(count)!;
};

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Distance from each point to its nearest neighbour; Infinity when none is within `reach` */
function nearest(points: { x: number; y: number }[], reach: number): number[] {
  const cells = new Map<string, number[]>();
  const key = (x: number, y: number) => `${Math.floor(x / reach)},${Math.floor(y / reach)}`;
  points.forEach((p, i) => {
    const k = key(p.x, p.y);
    cells.set(k, [...(cells.get(k) ?? []), i]);
  });
  return points.map((p, i) => {
    let best = Infinity;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const j of cells.get(key(p.x + dx * reach, p.y + dy * reach)) ?? []) {
          if (j !== i) best = Math.min(best, Math.hypot(p.x - points[j].x, p.y - points[j].y));
        }
      }
    }
    return best;
  });
}

describe.each(SIZES)('layout of the first %i test items', (count) => {
  const graph = graphOf(count);

  it('gives the same positions for the same input', () => {
    expect(layoutGraph(graph)).toEqual(positionsOf(count));
  });

  it('gives every node a finite position', () => {
    expect(positionsOf(count).size).toBe(graph.nodes.length);
    for (const { x, y } of positionsOf(count).values()) {
      expect(Number.isFinite(x)).toBe(true);
      expect(Number.isFinite(y)).toBe(true);
    }
  });

  it('keeps the dots of items from overlapping on the screen (5% or less)', () => {
    const stretched = stretchToScreen(positionsOf(count), SCREEN, MARGIN);
    const fit = fitToScreen(stretched, SCREEN, MARGIN);
    const screen = graph.nodes
      .filter((node) => node.kind === 'item')
      .map((node) => stretched.get(node.id)!)
      .map((p) => ({ x: p.x * fit.scale + fit.x, y: p.y * fit.scale + fit.y }));
    const gaps = nearest(screen, 8);
    // A dot is drawn between 2 and 6.4 pt, half as wide as the typical gap to its neighbour
    const typical = median(gaps.map((gap) => Math.min(gap, 8)));
    const diameter = Math.min(6.4, Math.max(2, typical / 2));
    expect(gaps.filter((gap) => gap < diameter).length / gaps.length).toBeLessThanOrEqual(0.05);
  });

  it('fills the shape of the screen once stretched', () => {
    const { minX, maxX, minY, maxY } = boundsOf(stretchToScreen(positionsOf(count), SCREEN, MARGIN));
    const ratio = (maxY - minY) / (maxX - minX) / (SCREEN.height / SCREEN.width);
    expect(ratio).toBeGreaterThanOrEqual(0.33);
    expect(ratio).toBeLessThanOrEqual(3);
  });

  it('keeps the hubs apart', () => {
    const hubs = graph.nodes.filter((node) => node.kind === 'hub').map((node) => positionsOf(count).get(node.id)!);
    const gaps = nearest(hubs, 44);
    expect(gaps.filter((gap) => gap < 22).length / gaps.length).toBeLessThanOrEqual(0.05);
  });

  it('moves the nodes it already had very little when computed again from where they were', () => {
    const more = count === 10000 ? 10000 : count + Math.max(1, Math.round(count / 20));
    const base = count === 10000 ? graphOf(9500) : graph;
    const grown = count === 10000 ? graph : buildGraph(labItems(more));
    const before = layoutGraph(base);
    const after = layoutGraph(grown, before);
    const { minX, maxX } = boundsOf(before);
    const moved = [...before].map(([id, p]) => Math.hypot(after.get(id)!.x - p.x, after.get(id)!.y - p.y));
    expect(median(moved)).toBeLessThanOrEqual((maxX - minX) * 0.02);
  });
});

describe('layout time', () => {
  // One clean-up pass at 10,000 items cannot be split (about 20 ms in Node), so a slice may overrun SLICE_MS; the limit only guards against a slice of unbounded size.
  const SLICE_LIMIT_MS = 50;
  // Budgets: the simulator is about 5 times slower than Node here, and 10,000 items must settle in about 6 seconds there.
  it.each([
    [10, 1000],
    [100, 1000],
    [1000, 1000],
    [10000, 1300],
  ])('%i items settle within %i ms, in slices that stay short', (count, limit) => {
    const graph = graphOf(count);
    // Best of three runs (each figure on its own): load from parallel workers slows some runs, not all.
    let total = Infinity;
    let longest = Infinity;
    for (let attempt = 0; attempt < 3; attempt++) {
      const began = performance.now();
      const run = startLayout(graph);
      const setup = performance.now() - began;
      let slice = setup;
      for (let finished = false; !finished; ) {
        const t = performance.now();
        finished = run.step(SLICE_MS);
        slice = Math.max(slice, performance.now() - t);
      }
      total = Math.min(total, performance.now() - began);
      longest = Math.min(longest, slice);
      console.log(`layout ${count}: ${Math.round(performance.now() - began)} ms (setup ${Math.round(setup)}), longest slice ${slice.toFixed(1)} ms, ${JSON.stringify(run.stats())}`);
      if (total <= limit && longest <= SLICE_LIMIT_MS) break;
    }
    expect(total).toBeLessThanOrEqual(limit);
    expect(longest).toBeLessThanOrEqual(SLICE_LIMIT_MS);
  });

  it('keeps the clean-up within a work budget that does not grow with the number of items', () => {
    for (const count of SIZES) {
      const graph = graphOf(count);
      const run = startLayout(graph);
      run.step(Infinity);
      const { clearPasses } = run.stats();
      expect(clearPasses).toBeLessThanOrEqual(40);
      expect(clearPasses * graph.nodes.length).toBeLessThanOrEqual(250000);
    }
  });
});

describe('a new kind of hub added only to the table', () => {
  const table: HubTable = {
    ...HUB_TABLE,
    topic: { tier: 1, diameter: { min: 11, max: 11 }, color: 'platform', byPlatform: false, required: false },
    subtopic: { tier: 2, diameter: { min: 9, max: 9 }, color: 'platform', byPlatform: false, required: false },
  };
  // Two topics of three subtopics each; every item belongs to its topic and its subtopic.
  const graph: Graph = { nodes: [], edges: [] };
  const hubIndex = new Map<string, number>();
  const addHub = (hubKind: string, name: string, degree: number) => {
    hubIndex.set(`${hubKind}:${name}`, graph.nodes.length);
    graph.nodes.push({ id: `${hubKind}:${name}`, kind: 'hub', hubKind, platform: 'web', label: name, degree });
  };
  for (const topic of ['a', 'b']) {
    addHub('topic', topic, 30);
    for (const sub of [1, 2, 3]) addHub('subtopic', `${topic}${sub}`, 10);
  }
  for (const topic of ['a', 'b']) {
    for (const sub of [1, 2, 3]) {
      for (let k = 0; k < 10; k++) {
        const item = graph.nodes.length;
        graph.nodes.push({ id: `item:${topic}${sub}-${k}`, kind: 'item', platform: 'web', itemId: `${topic}${sub}-${k}` });
        graph.edges.push({ source: item, target: hubIndex.get(`topic:${topic}`)! }, { source: item, target: hubIndex.get(`subtopic:${topic}${sub}`)! });
      }
    }
  }

  it('is laid out with a finite position for every node, items gathered around their narrowest hub', () => {
    const positions = layoutGraph(graph, undefined, table);
    for (const node of graph.nodes) {
      const p = positions.get(node.id)!;
      expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    }
    const distance = (a: string, b: string) => Math.hypot(positions.get(a)!.x - positions.get(b)!.x, positions.get(a)!.y - positions.get(b)!.y);
    for (const sub of ['a1', 'b2']) {
      expect(distance(`item:${sub}-0`, `subtopic:${sub}`)).toBeLessThan(distance(`item:${sub}-0`, 'subtopic:a3'));
    }
  });

  it('is an unknown kind without its row', () => {
    expect(() => layoutGraph(graph)).toThrow('Unknown hub kind: topic');
  });

  it('is emphasised with its items, and its label comes before the narrower one', () => {
    expect(emphasiseHub(graph, 'topic:a').size).toBe(1 + 30);
    expect(emphasiseHub(graph, 'subtopic:b2').size).toBe(1 + 10);
    const box = { left: 0, top: 0, width: 50, height: 14 };
    const candidate = (id: string, kind: string, degree: number): LabelCandidate => {
      const spec = specOf(table, kind);
      return { id, ...box, required: spec.required, priority: labelPriority(spec, degree) };
    };
    // The sub-topic has the same box and more items, but the topic is broader, so it wins the place.
    expect([...chooseLabels([candidate('subtopic:a1', 'subtopic', 99), candidate('topic:a', 'topic', 30)], null)]).toEqual(['topic:a']);
  });
});
