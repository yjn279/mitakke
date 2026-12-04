/** How dots and lines are drawn, from the space on screen (pure). */
import type { Graph } from './build';
import { clamp, type Size } from './fit';
import type { Positions } from './layout';
import type { ViewTransform } from './pick';

/** The dot of an item, in points on screen */
export const DOT_MIN = 2;
export const DOT_MAX = 6.4;
/** The faintest a line gets, however many are drawn */
export const LINE_MIN_OPACITY = 0.04;
/** Lines per 10,000 square points of screen at which they have half their opacity */
const LINE_HALF_DENSITY = 8;

/** The diameter of an item's dot when its nearest neighbour is `spacing` points away: half the gap, within the limits */
export const dotDiameter = (spacing: number): number => clamp(spacing / 2, DOT_MIN, DOT_MAX);

/** The opacity of lines when `density` of them (per 10,000 square points of screen) are drawn: fainter as they get denser */
export const lineOpacity = (density: number): number => clamp(1 / (1 + density / LINE_HALF_DENSITY), LINE_MIN_OPACITY, 1);

/** The largest hub dot at full size, in points: the reference a crowd of hubs is shrunk against */
const HUB_DOT_REFERENCE = 16;

/**
 * How much hub dots shrink on screen (1 = full size) when hubs sit `spacing` points from their nearest hub: a hub's dot
 * takes at most half that gap, so a crowd of hubs does not fill the screen. Never below the smallest dot.
 */
export const hubDotScale = (spacing: number): number => clamp(spacing / 2 / HUB_DOT_REFERENCE, DOT_MIN / HUB_DOT_REFERENCE, 1);

/** A hub dot's diameter at `scale` (see `hubDotScale`): the full diameter when 1, otherwise shrunk but not below the smallest dot */
export const hubDotDiameter = (full: number, scale: number): number => (scale >= 1 ? full : Math.max(DOT_MIN, full * scale));

/** The farthest ring of cells searched around a point; a point with nothing that near is a stray and has no gap */
const MAX_RING = 24;

/** The middle distance from an item to its nearest neighbour, in layout units (Infinity with fewer than two items) */
export function itemSpacing(points: { x: number; y: number }[]): number {
  if (points.length < 2) return Infinity;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const xs = new Float64Array(points.length);
  const ys = new Float64Array(points.length);
  for (let i = 0; i < points.length; i++) {
    const { x, y } = points[i]!;
    xs[i] = x;
    ys[i] = y;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  // Cells an eighth as wide as the typical gap if the points were spread evenly, so that gathered items do not crowd a cell; the nearest neighbour is searched ring by ring
  const count = points.length;
  const cell = Math.max(Math.sqrt(((maxX - minX) * (maxY - minY)) / count) / 8, 1e-6);
  const cols = Math.floor((maxX - minX) / cell) + 1;
  const rows = Math.floor((maxY - minY) / cell) + 1;
  const head = new Int32Array(cols * rows).fill(-1);
  const next = new Int32Array(count);
  const col = new Int32Array(count);
  const row = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    col[i] = ((xs[i]! - minX) / cell) | 0;
    row[i] = ((ys[i]! - minY) / cell) | 0;
    const c = row[i]! * cols + col[i]!;
    next[i] = head[c]!;
    head[c] = i;
  }
  const gaps = new Float64Array(count);
  let found = 0;
  for (let i = 0; i < count; i++) {
    const px = xs[i]!;
    const py = ys[i]!;
    let best = Infinity;
    // Rings of cells around the point, nearest first, until nothing in a farther ring can be closer
    for (let ring = 0; ring <= MAX_RING && best > ((ring - 1) * cell) ** 2; ring++) {
      for (let r = row[i]! - ring; r <= row[i]! + ring; r++) {
        if (r < 0 || r >= rows) continue;
        const edge = r === row[i]! - ring || r === row[i]! + ring;
        for (let c = col[i]! - ring; c <= col[i]! + ring; c += edge || ring === 0 ? 1 : 2 * ring) {
          if (c < 0 || c >= cols) continue;
          for (let j = head[r * cols + c]!; j >= 0; j = next[j]!) {
            if (j === i) continue;
            const dx = px - xs[j]!;
            const dy = py - ys[j]!;
            const d = dx * dx + dy * dy;
            if (d < best) best = d;
          }
        }
      }
    }
    if (best !== Infinity) gaps[found++] = Math.sqrt(best);
  }
  if (found === 0) return Infinity;
  return gaps.subarray(0, found).sort()[Math.floor(found / 2)]!;
}

/** The number of lines that touch the screen, per 10,000 square points of it */
export function lineDensity(graph: Graph, positions: Positions, view: ViewTransform, size: Size): number {
  let count = 0;
  const on = (id: string) => {
    const p = positions.get(id)!;
    const x = p.x * view.scale + view.x;
    const y = p.y * view.scale + view.y;
    return x >= 0 && x <= size.width && y >= 0 && y <= size.height;
  };
  for (const edge of graph.edges) {
    if (on(graph.nodes[edge.source]!.id) || on(graph.nodes[edge.target]!.id)) count++;
  }
  return (count / Math.max(size.width * size.height, 1)) * 10000;
}
