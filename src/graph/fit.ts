/** Fits a layout to the screen (pure). */
import type { Positions } from './layout';

export type Size = { width: number; height: number };
export type Fit = { scale: number; x: number; y: number };

/** Largest scale of the first view, so a graph of one or two items never becomes huge. */
export const MAX_FIT_SCALE = 1.6;

/**
 * The scale and translation that centers all points in `size` with `margin` kept free on every side.
 * A point (px, py) appears at (px * scale + x, py * scale + y).
 */
export function fitToScreen(positions: Positions, size: Size, margin: number): Fit {
  if (positions.size === 0) return { scale: 1, x: size.width / 2, y: size.height / 2 };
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
