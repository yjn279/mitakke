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
  const { minX, maxX, minY, maxY } = coreBounds(positions);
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

/** `value` limited to [low, high] */
export function clamp(value: number, low: number, high: number): number {
  'worklet';
  return Math.min(high, Math.max(low, value));
}

/** The tallest the layout may be stretched, as a multiple of its natural height */
export const MAX_STRETCH = 3;

/**
 * The layout stretched vertically so that its shape matches the screen's. A round layout on a tall screen would
 * leave the top and bottom empty. Stretching only moves points apart, so nothing starts to overlap.
 */
export function stretchToScreen(positions: Positions, size: Size, margin: number): Positions {
  if (positions.size === 0) return positions;
  const { minX, maxX, minY, maxY } = coreBounds(positions);
  const width = maxX - minX;
  const height = maxY - minY;
  if (width <= 0 || height <= 0) return positions;
  const screenShape = Math.max(size.height - margin * 2, 1) / Math.max(size.width - margin * 2, 1);
  const factor = clamp((screenShape * width) / height, 1, MAX_STRETCH);
  const centerY = (minY + maxY) / 2;
  const stretched: Positions = new Map();
  for (const [id, p] of positions) stretched.set(id, { x: p.x, y: centerY + (p.y - centerY) * factor });
  return stretched;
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

/** The share of nodes left out at each end of each axis when fitting, so a few strays do not shrink the overview */
const STRAY_SHARE = 0.0025;

/**
 * The box that holds the nodes except the strays: at least 99% of them (a graph of fewer than 400 nodes has no strays).
 * The overview fits this box; panning is limited by the box of every node.
 */
export function coreBounds(positions: Positions): Bounds {
  const xs = new Float64Array(positions.size);
  const ys = new Float64Array(positions.size);
  let n = 0;
  for (const p of positions.values()) {
    xs[n] = p.x;
    ys[n++] = p.y;
  }
  xs.sort();
  ys.sort();
  const cut = Math.floor(positions.size * STRAY_SHARE);
  return { minX: xs[cut]!, maxX: xs[xs.length - 1 - cut]!, minY: ys[cut]!, maxY: ys[ys.length - 1 - cut]! };
}

/** The zoom range, as multiples of the scale that fits the whole graph */
export const MIN_ZOOM = 0.6;
export const MAX_ZOOM = 8;
/** The largest scale reaches at least this, where stickers are at full size, however large the graph */
export const MIN_MAX_SCALE = 2;
/** How much of the graph must stay on screen while panning, in points */
const KEEP_VISIBLE = 80;

/** `scale` limited to the zoom range around `fitScale`. These run on the UI thread during gestures. */
export function clampScale(scale: number, fitScale: number): number {
  'worklet';
  return Math.min(Math.max(fitScale * MAX_ZOOM, MIN_MAX_SCALE), Math.max(fitScale * MIN_ZOOM, scale));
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

/** The view after a pan: the content moves exactly as far as the finger did, within `range`. */
export function panView(start: { x: number; y: number }, translation: { x: number; y: number }, range: Bounds) {
  'worklet';
  return {
    x: clamp(start.x + translation.x, range.minX, range.maxX),
    y: clamp(start.y + translation.y, range.minY, range.maxY),
  };
}

/** The view after a pinch: the content point that was under the fingers at the start stays under them. */
export function pinchView(
  start: { scale: number; x: number; y: number; focalX: number; focalY: number },
  gestureScale: number,
  focal: { x: number; y: number },
  fitScale: number,
  bounds: Bounds,
  size: Size,
) {
  'worklet';
  const scale = clampScale(start.scale * gestureScale, fitScale);
  const ratio = scale / start.scale;
  const range = translateRange(scale, bounds, size);
  return {
    scale,
    x: clamp(focal.x - (start.focalX - start.x) * ratio, range.minX, range.maxX),
    y: clamp(focal.y - (start.focalY - start.y) * ratio, range.minY, range.maxY),
  };
}

/** Slower releases than this (points per second) stop at once instead of gliding on. */
export const FLING_MIN_SPEED = 250;

/** The velocity to glide on with after release: none for a slow release, so the view stays where the finger left it. */
export function flingVelocity(velocity: number): number {
  'worklet';
  return Math.abs(velocity) < FLING_MIN_SPEED ? 0 : velocity;
}
