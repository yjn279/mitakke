/** Picks nodes by touch and decides which nodes to emphasise (pure). */
import type { Graph } from './build';
import { stickerScale } from './stickers';

export type Target = {
  id: string;
  /** Position in layout coordinates */
  x: number;
  y: number;
  /** Radius on screen, in points */
  radius: number;
  /** The node is scaled like a sticker (`stickerScale`), so its radius is too */
  shrinks?: boolean;
};

/** A point is shown at (x * scale + tx, y * scale + ty) */
export type ViewTransform = { scale: number; x: number; y: number };

/**
 * The node under a touch at screen point (`x`, `y`): within its radius plus `slop`, and the nearest if several are.
 * Empty space returns null.
 */
export function hitTest(targets: Target[], x: number, y: number, view: ViewTransform, slop: number): string | null {
  let best: string | null = null;
  let bestDistance = Infinity;
  for (const target of targets) {
    const distance = Math.hypot(target.x * view.scale + view.x - x, target.y * view.scale + view.y - y);
    const radius = target.shrinks ? target.radius * stickerScale(view.scale) : target.radius;
    if (distance > radius + slop) continue;
    if (distance < bestDistance || (distance === bestDistance && best !== null && target.id < best)) {
      best = target.id;
      bestDistance = distance;
    }
  }
  return best;
}

/** The hub and every item connected to it */
export function emphasiseHub(graph: Graph, hubId: string): Set<string> {
  const result = new Set([hubId]);
  for (const edge of graph.edges) {
    if (graph.nodes[edge.target].id === hubId) result.add(graph.nodes[edge.source].id);
  }
  return result;
}

/** The given items and every hub they connect to */
export function emphasiseItems(graph: Graph, nodeIds: ReadonlySet<string>): Set<string> {
  const result = new Set<string>();
  for (const edge of graph.edges) {
    const item = graph.nodes[edge.source].id;
    if (!nodeIds.has(item)) continue;
    result.add(item);
    result.add(graph.nodes[edge.target].id);
  }
  return result;
}

/** The node id of a saved item */
export const itemNodeId = (itemId: string) => `item:${itemId}`;
