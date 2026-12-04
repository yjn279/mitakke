/**
 * Settles node positions (pure). The same input always gives the same positions.
 *
 * Items gather around their narrowest hub, so the layout is built from the hubs outward and every cost grows
 * linearly with the number of items:
 * 1. The hubs alone are settled with d3-force. Each hub is a disc as large as the items gathered around it.
 * 2. Every item takes a slot on a sunflower spiral around its hub, which is overlap-free by itself.
 * 3. Items that still overlap (an item that was carried over, a crowded edge) are pushed apart on a grid until nothing
 *    overlaps or the passes run out.
 */
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from 'd3-force';

import type { Graph } from './build';
import { HUB_TABLE, specOf, type HubTable } from './hubs';

export type Point = { x: number; y: number };
export type Positions = Map<string, Point>;

/** Space kept around a node, in layout units. An item's is half a sticker (38 pt) at the scale where the layout is 1:1. */
const ITEM_RADIUS = 16;
const HUB_RADIUS = 22;

/** Sunflower spiral: the k-th member sits at CLUSTER_STEP * sqrt(k + CLUSTER_HOLE), which keeps members ITEM_RADIUS * 2 apart. */
const CLUSTER_STEP = 19;
/** Slots left empty at the middle of a cluster for the hub itself */
const CLUSTER_HOLE = 4;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Alpha the hub simulation ends at, and the alpha it starts at when nothing is carried over */
const ALPHA_END = 0.001;
/** Hub simulation steps: many for few hubs, fewer as hubs multiply; continuous in the number of hubs. */
const hubTicks = (hubs: number) => Math.round(12 + 145 / (1 + hubs / 150));
/** How much of the average push a disc takes in one pass */
const RELAX_RATE = 1.2;
/** Most clean-up passes. Fewer run when nothing overlaps any more. */
const RELAX_PASSES_MAX = 40;
/** Clean-up work in node-passes: a pass costs about as much as the nodes it visits, so more nodes mean fewer passes. */
const RELAX_WORK = 100000;
const relaxPasses = (nodes: number) => Math.round(Math.min(RELAX_PASSES_MAX, Math.max(1, RELAX_WORK / Math.max(nodes, 1))));
/** Overlap, as a share of an item's radius, below which the clean-up stops */
const RELAX_TOLERANCE = 0.3;

/** The neighbouring cells visited from a cell, as (dx, dy) pairs: right and below, so each pair of cells is met once */
const FORWARD_CELLS = [1, 0, -1, 1, 0, 1, 1, 1];

type HubNode = SimulationNodeDatum & { index: number; radius: number; degree: number };

/** Hash a string to [0, 1) so new nodes start at reproducible, distinct spots. */
function unit(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}

/** A layout in progress. Running it in slices gives the same positions as running it at once. */
export type LayoutRun = {
  /** Does steps until about budgetMs has passed (at least one). Returns true when the layout is finished. */
  step(budgetMs: number): boolean;
  positions(): Positions;
  /** How much work has been done so far */
  stats(): { hubTicks: number; clearPasses: number };
};

/**
 * Starts the layout of `graph`. `previous` seeds the start: nodes that already had a position keep it, and new
 * nodes start next to the hubs they connect to. `table` says how each kind of hub behaves.
 */
export function startLayout(graph: Graph, previous?: Positions, table: HubTable = HUB_TABLE): LayoutRun {
  const { nodes, edges } = graph;
  const count = nodes.length;
  const hubOf = new Int32Array(count).fill(-1); // node index -> hub number
  const hubNodes: number[] = []; // hub number -> node index
  nodes.forEach((node, i) => {
    if (node.kind !== 'hub') return;
    hubOf[i] = hubNodes.length;
    hubNodes.push(i);
  });
  const tierOf = hubNodes.map((i) => {
    const node = nodes[i];
    return node.kind === 'hub' ? specOf(table, node.hubKind).tier : 0;
  });

  // The hubs of each item, and the number of connections of each hub
  const itemHubs = nodes.map((): number[] => []);
  const degree = new Float64Array(hubNodes.length);
  for (const e of edges) {
    itemHubs[e.source].push(hubOf[e.target]);
    degree[hubOf[e.target]]++;
  }

  // An item belongs to its narrowest hub (the deeper tier, then the smaller one); it takes the next free slot there.
  const home = new Int32Array(count).fill(-1);
  const slot = new Int32Array(count);
  const members = new Float64Array(hubNodes.length);
  let loose = 0;
  nodes.forEach((node, i) => {
    if (node.kind !== 'item') return;
    let best = -1;
    for (const h of itemHubs[i]) {
      if (best < 0 || tierOf[h] > tierOf[best] || (tierOf[h] === tierOf[best] && degree[h] < degree[best])) best = h;
    }
    home[i] = best;
    slot[i] = best >= 0 ? members[best]++ : loose++;
  });

  const x = new Float64Array(count);
  const y = new Float64Array(count);
  const carried = new Uint8Array(count);
  let hasPrevious = false;
  if (previous) {
    nodes.forEach((node, i) => {
      const old = previous.get(node.id);
      if (!old) return;
      carried[i] = 1;
      hasPrevious = true;
      x[i] = old.x;
      y[i] = old.y;
    });
  }

  // Hubs: a disc as large as the items gathered around it, kept apart by collision and joined to the hubs it shares items with
  const radiusOf = (h: number) => Math.max(HUB_RADIUS, CLUSTER_STEP * Math.sqrt(members[h] + CLUSTER_HOLE)) + ITEM_RADIUS;
  const hubs: HubNode[] = hubNodes.map((i, h) => ({ index: i, radius: radiusOf(h), degree: degree[h] }));
  // Hubs that share items are linked, once per item whose narrowest hub is the other end
  const linkWeight = new Map<number, number>();
  nodes.forEach((node, i) => {
    if (node.kind !== 'item' || home[i] < 0) return;
    for (const h of itemHubs[i]) {
      if (h === home[i]) continue;
      const key = Math.min(h, home[i]) * hubNodes.length + Math.max(h, home[i]);
      linkWeight.set(key, (linkWeight.get(key) ?? 0) + 1);
    }
  });
  const links = [...linkWeight].sort((a, b) => a[0] - b[0]).map(([key, weight]) => ({
    source: Math.floor(key / hubNodes.length),
    target: key % hubNodes.length,
    weight,
  }));

  // Hubs start where they were, or on a spiral that grows with their sizes, broadest tier in the middle.
  const start = hubs.map((_, h) => h).sort((a, b) => tierOf[a] - tierOf[b] || a - b);
  let area = 0;
  start.forEach((h, rank) => {
    area += hubs[h].radius ** 2;
    const node = nodes[hubNodes[h]];
    if (carried[hubNodes[h]]) {
      hubs[h].x = x[hubNodes[h]];
      hubs[h].y = y[hubNodes[h]];
    } else {
      const angle = rank * GOLDEN_ANGLE + unit(node.id) * 0.5;
      hubs[h].x = Math.sqrt(area) * Math.cos(angle);
      hubs[h].y = Math.sqrt(area) * Math.sin(angle);
    }
  });

  const simulation = forceSimulation<HubNode>(hubs)
    .force(
      'link',
      forceLink<HubNode, { source: number | HubNode; target: number | HubNode; weight: number }>(links)
        .distance((link) => (link.source as HubNode).radius + (link.target as HubNode).radius)
        .strength((link) => Math.min(0.6, 0.1 + 0.05 * Math.sqrt(link.weight))),
    )
    .force('charge', forceManyBody<HubNode>().strength((hub) => -30 - 2 * Math.sqrt(hub.degree)).theta(1.2))
    .force('collide', forceCollide<HubNode>((hub) => hub.radius))
    // A gentle pull keeps separate groups from drifting apart.
    .force('x', forceX<HubNode>(0).strength(0.05))
    .force('y', forceY<HubNode>(0).strength(0.05))
    .stop();

  // The slot of an item: its place around its hub, relative to the hub
  const hubAngle = hubNodes.map((i) => unit(nodes[i].id) * Math.PI * 2);
  const offsetX = new Float64Array(count);
  const offsetY = new Float64Array(count);
  nodes.forEach((node, i) => {
    if (node.kind !== 'item') return;
    const r = CLUSTER_STEP * Math.sqrt(slot[i] + CLUSTER_HOLE);
    const angle = slot[i] * GOLDEN_ANGLE + (home[i] >= 0 ? hubAngle[home[i]] : 0);
    offsetX[i] = r * Math.cos(angle);
    offsetY[i] = r * Math.sin(angle);
  });

  /** Writes the hubs' places, and the items that are not carried over (around their hubs), to x / y */
  const place = () => {
    hubs.forEach((hub, h) => {
      x[hubNodes[h]] = hub.x ?? 0;
      y[hubNodes[h]] = hub.y ?? 0;
    });
    nodes.forEach((node, i) => {
      if (node.kind !== 'item' || carried[i]) return;
      const h = home[i];
      x[i] = (h >= 0 ? (hubs[h].x ?? 0) : 0) + offsetX[i];
      y[i] = (h >= 0 ? (hubs[h].y ?? 0) : 0) + offsetY[i];
    });
  };

  // The work is a sequence of small steps in two phases: hub simulation ticks, then clearing the overlaps of the
  // items. Carried-over hubs keep their places, so only the second phase runs.
  const ticks = hasPrevious ? 0 : hubTicks(hubs.length);
  simulation.alphaDecay(1 - ALPHA_END ** (1 / Math.max(ticks, 1)));
  simulation.alpha(1);
  let phase: 'hubs' | 'items' | 'done' = hasPrevious ? 'items' : 'hubs';
  let done = 0;
  let hubTicksDone = 0;
  let clearPassesDone = 0;
  const maxPasses = relaxPasses(count);
  const scratch = scratchFor(count);
  const reach = new Float64Array(count);
  const movable = new Uint8Array(count);
  nodes.forEach((node, i) => {
    reach[i] = node.kind === 'hub' ? HUB_RADIUS : ITEM_RADIUS;
    movable[i] = node.kind === 'item' ? 1 : 0;
  });

  if (hasPrevious) {
    // A hub that is new starts where the items it holds are
    const sum = hubs.map(() => ({ x: 0, y: 0, n: 0 }));
    nodes.forEach((_, i) => {
      if (home[i] < 0 || !carried[i]) return;
      sum[home[i]].x += x[i];
      sum[home[i]].y += y[i];
      sum[home[i]].n++;
    });
    hubs.forEach((hub, h) => {
      if (carried[hubNodes[h]]) return;
      const angle = unit(nodes[hubNodes[h]].id) * Math.PI * 2;
      hub.x = sum[h].n ? sum[h].x / sum[h].n : Math.cos(angle) * 200;
      hub.y = sum[h].n ? sum[h].y / sum[h].n : Math.sin(angle) * 200;
    });
  }
  place();

  /** Does one small step of the current phase */
  const work = () => {
    if (phase === 'hubs') {
      simulation.tick();
      hubTicksDone++;
      if (++done >= ticks) {
        place();
        phase = 'items';
        done = 0;
      }
    } else if (phase === 'items') {
      const deepest = relaxPass(count, x, y, reach, movable, scratch);
      clearPassesDone++;
      if (deepest < RELAX_TOLERANCE * ITEM_RADIUS || ++done >= maxPasses) phase = 'done';
    }
  };

  return {
    step(budgetMs) {
      const end = performance.now() + budgetMs;
      do {
        if (phase === 'done') break;
        work();
      } while (performance.now() < end);
      return phase === 'done';
    },
    stats: () => ({ hubTicks: hubTicksDone, clearPasses: clearPassesDone }),
    positions() {
      if (phase === 'hubs') place();
      const result: Positions = new Map();
      nodes.forEach((node, i) => result.set(node.id, { x: x[i], y: y[i] }));
      return result;
    },
  };
}

/** Working memory of `relaxPass`, kept between passes so that a pass does not allocate */
type Scratch = { head: Int32Array; next: Int32Array; dx: Float64Array; dy: Float64Array; touching: Int32Array };
const scratchFor = (count: number): Scratch => ({
  head: new Int32Array(0),
  next: new Int32Array(count),
  dx: new Float64Array(count),
  dy: new Float64Array(count),
  touching: new Int32Array(count),
});

/**
 * One pass that pushes overlapping discs apart: a movable disc gives way to a fixed one, and two movable discs share
 * the push. Returns the deepest overlap found before the push. A grid keeps the cost proportional to the number of
 * discs, not its square.
 */
function relaxPass(count: number, x: Float64Array, y: Float64Array, radius: Float64Array, movable: Uint8Array, scratch: Scratch): number {
  if (count === 0) return 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let widest = 0;
  for (let i = 0; i < count; i++) {
    minX = Math.min(minX, x[i]);
    minY = Math.min(minY, y[i]);
    maxX = Math.max(maxX, x[i]);
    maxY = Math.max(maxY, y[i]);
    widest = Math.max(widest, radius[i]);
  }
  // Cells are at least as wide as the largest pair distance that can touch, and there are at most about 2 per disc.
  const cell = Math.max(widest * 2, Math.sqrt(((maxX - minX) * (maxY - minY)) / (2 * count)));
  const cols = Math.floor((maxX - minX) / cell) + 1;
  const rows = Math.floor((maxY - minY) / cell) + 1;
  if (scratch.head.length < cols * rows) scratch.head = new Int32Array(cols * rows);
  const { head, next, dx, dy, touching } = scratch;
  head.fill(-1, 0, cols * rows);
  dx.fill(0);
  dy.fill(0);
  touching.fill(0);
  for (let i = 0; i < count; i++) {
    const c = Math.floor((y[i] - minY) / cell) * cols + Math.floor((x[i] - minX) / cell);
    next[i] = head[c];
    head[c] = i;
  }
  let deepest = 0;
  const push = (i: number, j: number) => {
    if (!movable[i] && !movable[j]) return;
    const reach = radius[i] + radius[j];
    let ux = x[i] - x[j];
    let uy = y[i] - y[j];
    const squared = ux * ux + uy * uy;
    if (squared >= reach * reach) return;
    let d = Math.sqrt(squared);
    if (d < 1e-6) {
      const angle = ((i * 7 + j * 13) % 360) * (Math.PI / 180);
      ux = Math.cos(angle);
      uy = Math.sin(angle);
      d = 1e-6;
    } else {
      ux /= d;
      uy /= d;
    }
    const depth = reach - d;
    deepest = Math.max(deepest, depth);
    const share = movable[i] && movable[j] ? 0.5 : 1;
    if (movable[i]) {
      dx[i] += ux * depth * share;
      dy[i] += uy * depth * share;
      touching[i]++;
    }
    if (movable[j]) {
      dx[j] -= ux * depth * share;
      dy[j] -= uy * depth * share;
      touching[j]++;
    }
  };
  for (let c = 0; c < cols * rows; c++) {
    const cx = c % cols;
    const cy = (c - cx) / cols;
    for (let i = head[c]; i >= 0; i = next[i]) {
      for (let j = next[i]; j >= 0; j = next[j]) push(i, j);
      for (let k = 0; k < FORWARD_CELLS.length; k += 2) {
        const nx = cx + FORWARD_CELLS[k];
        const ny = cy + FORWARD_CELLS[k + 1];
        if (nx < 0 || nx >= cols || ny >= rows) continue;
        for (let j = head[ny * cols + nx]; j >= 0; j = next[j]) push(i, j);
      }
    }
  }
  for (let i = 0; i < count; i++) {
    if (!movable[i]) continue;
    // A disc pushed by several others moves by the average of the pushes, so that crowds settle instead of overshooting
    const n = Math.max(touching[i], 1);
    x[i] += (dx[i] / n) * RELAX_RATE;
    y[i] += (dy[i] / n) * RELAX_RATE;
  }
  return deepest;
}

/** Positions for every node of `graph`, by node id, computed at once. */
export function layoutGraph(graph: Graph, previous?: Positions, table: HubTable = HUB_TABLE): Positions {
  const run = startLayout(graph, previous, table);
  run.step(Infinity);
  return run.positions();
}

/** How long the structure must stay unchanged before a new layout starts (the first layout starts at once). */
export const SETTLE_MS = 300;
/** Time spent computing before yielding to the screen */
export const SLICE_MS = 8;

/** How often a layout in progress is shown, in milliseconds */
export const PREVIEW_MS = 400;

/**
 * Computes the layout after the structure has settled, in short slices with the screen getting control in between.
 * `onProgress` receives the positions as they are so far, after the first slice and then at most every `previewMs`,
 * so that something can be drawn before the layout is done. It is never called after `onDone`.
 * Returns a function that cancels it; a cancelled layout never calls `onDone` or `onProgress`. Callers cancel when the
 * structure changes again.
 */
export function scheduleLayout(
  graph: Graph,
  previous: Positions | undefined,
  onDone: (positions: Positions) => void,
  {
    settleMs = SETTLE_MS,
    sliceMs = SLICE_MS,
    previewMs = PREVIEW_MS,
    onProgress,
    onStart,
  }: {
    settleMs?: number;
    sliceMs?: number;
    previewMs?: number;
    onProgress?: (positions: Positions) => void;
    /** Called once, when the computation begins (after the wait for the structure to stop changing) */
    onStart?: () => void;
  } = {},
): () => void {
  let run: LayoutRun | undefined;
  let timer: ReturnType<typeof setTimeout>;
  // A first layout is shown at once and as it goes; a later one once, when it takes longer than `previewMs`
  // (every showing costs a redraw of the whole scene, which would delay the layout itself)
  let lastShown = -Infinity;
  let shown = false;
  const advance = () => {
    if (!run) {
      onStart?.();
      run = startLayout(graph, previous);
      if (previous) lastShown = performance.now();
    }
    if (run.step(sliceMs)) {
      onDone(run.positions());
      return;
    }
    const now = performance.now();
    if (onProgress && now - lastShown >= previewMs && !(previous && shown)) {
      lastShown = now;
      shown = true;
      onProgress(run.positions());
    }
    timer = setTimeout(advance, 0);
  };
  timer = setTimeout(advance, previous ? settleMs : 0);
  return () => clearTimeout(timer);
}
