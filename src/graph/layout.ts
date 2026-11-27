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

type SimNode = SimulationNodeDatum & { id: string; hub: boolean; weight: number };

/** Hash a string to [0, 1) so new nodes start at reproducible, distinct spots. */
function unit(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}

/**
 * Positions for every node of `graph`, by node id. `previous` seeds the start: nodes that already had a position
 * keep it, and new nodes start next to the hubs they connect to.
 */
export function layoutGraph(graph: Graph, previous?: Positions): Positions {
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
    .force('collide', forceCollide<SimNode>((n) => (n.hub ? 14 : 7)))
    // A gentle pull keeps separate groups from drifting apart.
    .force('x', forceX<SimNode>(0).strength(0.09))
    .force('y', forceY<SimNode>(0).strength(0.09))
    .stop();

  simulation.alpha(hasPrevious ? ALPHA_CARRIED : ALPHA_FRESH);
  for (let i = 0; i < TICKS; i++) simulation.tick();

  return new Map(nodes.map((n) => [n.id, { x: n.x ?? 0, y: n.y ?? 0 }]));
}
