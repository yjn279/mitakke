/** Settles node positions with d3-force (pure). The same input always gives the same positions. */
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from 'd3-force';

import type { Graph } from './build';

export type Point = { x: number; y: number };
export type Positions = Map<string, Point>;

/** Number of simulation steps. Fixed, so the cost and the result are predictable. */
const TICKS = 220;
/** Starting energy when positions are carried over: low, so unchanged nodes barely move. */
const ALPHA_CARRIED = 0.12;
const ALPHA_FRESH = 1;

/** Space kept around a node, in layout units. An item's is half a sticker (38 pt) at the scale where the layout is 1:1. */
const ITEM_RADIUS = 16;
const HUB_RADIUS = 22;

type SimNode = SimulationNodeDatum & { id: string; hub: boolean; weight: number };

/** Hash a string to [0, 1) so new nodes start at reproducible, distinct spots. */
function unit(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}

/** A layout in progress. Running it in slices gives the same positions as running it at once. */
export type LayoutRun = {
  /** Runs ticks until about budgetMs has passed (at least one). Returns true when the layout is finished. */
  step(budgetMs: number): boolean;
  positions(): Positions;
};

/**
 * Starts the layout of `graph`. `previous` seeds the start: nodes that already had a position
 * keep it, and new nodes start next to the hubs they connect to.
 */
export function startLayout(graph: Graph, previous?: Positions): LayoutRun {
  const degree = graph.nodes.map(() => 0);
  for (const e of graph.edges) {
    degree[e.source]++;
    degree[e.target]++;
  }
  const nodes: SimNode[] = graph.nodes.map((node, i) => ({
    id: node.id,
    hub: node.kind === 'hub',
    weight: degree[i],
  }));

  // Neighbours of each node, for placing new nodes near their hubs.
  const neighbours = graph.nodes.map((): number[] => []);
  for (const e of graph.edges) {
    neighbours[e.source].push(e.target);
    neighbours[e.target].push(e.source);
  }

  const hasPrevious = previous !== undefined && previous.size > 0;
  nodes.forEach((node, i) => {
    const old = previous?.get(node.id);
    if (old) {
      node.x = old.x;
      node.y = old.y;
      return;
    }
    if (!hasPrevious) return; // d3 places the first layout on a sunflower spiral
    const anchors = neighbours[i].map((j) => previous!.get(graph.nodes[j].id)).filter((p): p is Point => !!p);
    const angle = unit(node.id) * Math.PI * 2;
    const base = anchors.length
      ? { x: anchors.reduce((s, p) => s + p.x, 0) / anchors.length, y: anchors.reduce((s, p) => s + p.y, 0) / anchors.length }
      : { x: 0, y: 0 };
    node.x = base.x + Math.cos(angle) * 30;
    node.y = base.y + Math.sin(angle) * 30;
  });

  const links = graph.edges.map((e) => ({ source: e.source, target: e.target }));
  const simulation = forceSimulation<SimNode>(nodes)
    .force(
      'link',
      forceLink<SimNode, { source: number | SimNode; target: number | SimNode }>(links)
        // Items sit farther from a hub that has many of them.
        .distance((link) => 26 + 3 * Math.sqrt((link.target as SimNode).weight))
        .strength(0.6),
    )
    .force('charge', forceManyBody<SimNode>().strength((n) => (n.hub ? -140 - 6 * n.weight : -26)).distanceMax(400))
    .force('collide', forceCollide<SimNode>((n) => (n.hub ? HUB_RADIUS : ITEM_RADIUS)))
    // A gentle pull keeps separate groups from drifting apart.
    .force('x', forceX<SimNode>(0).strength(0.09))
    .force('y', forceY<SimNode>(0).strength(0.09))
    .stop();

  simulation.alpha(hasPrevious ? ALPHA_CARRIED : ALPHA_FRESH);
  let ticks = 0;
  return {
    step(budgetMs) {
      const end = performance.now() + budgetMs;
      do {
        simulation.tick();
        ticks++;
      } while (ticks < TICKS && performance.now() < end);
      return ticks >= TICKS;
    },
    positions: () => new Map(nodes.map((n) => [n.id, { x: n.x ?? 0, y: n.y ?? 0 }])),
  };
}

/** Positions for every node of `graph`, by node id, computed at once. */
export function layoutGraph(graph: Graph, previous?: Positions): Positions {
  const run = startLayout(graph, previous);
  run.step(Infinity);
  return run.positions();
}

/** How long the structure must stay unchanged before a new layout starts (the first layout starts at once). */
export const SETTLE_MS = 800;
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
  }: { settleMs?: number; sliceMs?: number; previewMs?: number; onProgress?: (positions: Positions) => void } = {},
): () => void {
  const run = startLayout(graph, previous);
  let timer: ReturnType<typeof setTimeout>;
  let lastShown = -Infinity;
  const advance = () => {
    if (run.step(sliceMs)) {
      onDone(run.positions());
      return;
    }
    const now = performance.now();
    if (onProgress && now - lastShown >= previewMs) {
      lastShown = now;
      onProgress(run.positions());
    }
    timer = setTimeout(advance, 0);
  };
  timer = setTimeout(advance, previous ? settleMs : 0);
  return () => clearTimeout(timer);
}
