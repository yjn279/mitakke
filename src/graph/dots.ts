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

/** The middle distance from an item to its nearest neighbour, in layout units (Infinity with fewer than two items) */
export function itemSpacing(points: { x: number; y: number }[]): number {
  if (points.length < 2) return Infinity;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const { x, y } of points) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  // Cells about as wide as the typical gap if the points were spread evenly; a point's nearest neighbour is usually in the 3 x 3 cells around it
  const cell = Math.max(Math.sqrt(((maxX - minX) * (maxY - minY)) / points.length), 1e-6);
  const cells = new Map<string, number[]>();
  const keyOf = (x: number, y: number) => `${Math.floor((x - minX) / cell)},${Math.floor((y - minY) / cell)}`;
  points.forEach((p, i) => {
    const key = keyOf(p.x, p.y);
    const list = cells.get(key);
    if (list) list.push(i);
    else cells.set(key, [i]);
  });
  const gaps: number[] = [];
  points.forEach((p, i) => {
    let best = Infinity;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const j of cells.get(keyOf(p.x + dx * cell, p.y + dy * cell)) ?? []) {
          if (j !== i) best = Math.min(best, Math.hypot(p.x - points[j]!.x, p.y - points[j]!.y));
        }
      }
    }
    if (best !== Infinity) gaps.push(best);
  });
  if (gaps.length === 0) return Infinity;
  return gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)]!;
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
