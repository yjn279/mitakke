/** Fits a layout to the screen (pure). */
import type { Positions } from './layout';

export type Size = { width: number; height: number };
export type Fit = { scale: number; x: number; y: number };
export type Bounds = { minX: number; maxX: number; minY: number; maxY: number };

/** Largest scale of the first view, so a graph of one or two items never becomes huge. */
export const MAX_FIT_SCALE = 1.6;

/**
 * The scale and translation that centers all points in `size` with `margin` kept free on every side.
 * A point (px, py) appears at (px * scale + x, py * scale + y).
 */
export function fitToScreen(positions: Positions, size: Size, margin: number): Fit {
  if (positions.size === 0) return { scale: 1, x: size.width / 2, y: size.height / 2 };
  const { minX, maxX, minY, maxY } = boundsOf(positions);
  const availableW = Math.max(size.width - margin * 2, 1);
  const availableH = Math.max(size.height - margin * 2, 1);
  const scale = Math.min(
    MAX_FIT_SCALE,
    maxX > minX ? availableW / (maxX - minX) : Infinity,
    maxY > minY ? availableH / (maxY - minY) : Infinity,
  );
  return {
    scale,
    x: size.width / 2 - ((minX + maxX) / 2) * scale,
    y: size.height / 2 - ((minY + maxY) / 2) * scale,
  };
}

/** The box that contains every point (positions must not be empty) */
export function boundsOf(positions: Positions): Bounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const { x, y } of positions.values()) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return { minX, maxX, minY, maxY };
}

/** The zoom range, as multiples of the scale that fits the whole graph */
export const MIN_ZOOM = 0.6;
export const MAX_ZOOM = 8;
/** How much of the graph must stay on screen while panning, in points */
const KEEP_VISIBLE = 80;

/** `scale` limited to the zoom range around `fitScale`. These run on the UI thread during gestures. */
export function clampScale(scale: number, fitScale: number): number {
  'worklet';
  return Math.min(fitScale * MAX_ZOOM, Math.max(fitScale * MIN_ZOOM, scale));
}

/** The range of translation that keeps part of the graph on screen at `scale` */
export function translateRange(scale: number, bounds: Bounds, size: Size): Bounds {
  'worklet';
  const keepX = Math.min(KEEP_VISIBLE, size.width / 2);
  const keepY = Math.min(KEEP_VISIBLE, size.height / 2);
  return {
    minX: keepX - bounds.maxX * scale,
    maxX: size.width - keepX - bounds.minX * scale,
    minY: keepY - bounds.maxY * scale,
    maxY: size.height - keepY - bounds.minY * scale,
  };
}

/** `value` limited to [low, high] */
export function clamp(value: number, low: number, high: number): number {
  'worklet';
  return Math.min(high, Math.max(low, value));
}
