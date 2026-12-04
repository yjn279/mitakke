/** Chooses which hub labels to show so that they never overlap (pure). */

/** A box on screen, in points */
export type Box = { left: number; top: number; width: number; height: number };

export type LabelCandidate = Box & {
  id: string;
  /** Always shown (platform hubs) */
  required: boolean;
  /** Larger comes first among the optional ones (the number of connected items) */
  priority: number;
  /** Other places the label may take when its own box does not fit, in order of preference */
  alternatives?: Box[];
};

const GAP = 3;

/** Whether two boxes come within `gap` of each other */
export const overlaps = (a: Box, b: Box, gap: number = GAP) =>
  a.left < b.left + b.width + gap && b.left < a.left + a.width + gap && a.top < b.top + b.height + gap && b.top < a.top + a.height + gap;

/**
 * The labels to show, each with the box it takes: every required label at its own box, then optional ones by priority
 * at the first of their places (their own box, then the alternatives) that fits without overlapping each other or an
 * `obstacle` (a sticker, a tag), inside the screen's width when `viewportWidth` is given, and while the labels together
 * cover no more than `maxArea` (square points).
 */
export function placeLabels(
  candidates: LabelCandidate[],
  viewportWidth: number | null,
  obstacles: Box[] = [],
  maxArea: number = Infinity,
): Map<string, Box> {
  const ordered = [...candidates].sort(
    (a, b) => Number(b.required) - Number(a.required) || b.priority - a.priority || (a.id < b.id ? -1 : 1),
  );
  const shown = new Map<string, Box>();
  let area = 0;
  for (const candidate of ordered) {
    const size = candidate.width * candidate.height;
    if (candidate.required) {
      shown.set(candidate.id, candidate);
      area += size;
      continue;
    }
    if (area + size > maxArea) continue;
    const place = [candidate, ...(candidate.alternatives ?? [])].find(
      (box) =>
        (viewportWidth === null || (box.left >= 0 && box.left + box.width <= viewportWidth)) &&
        ![...shown.values()].some((other) => overlaps(box, other)) &&
        !obstacles.some((other) => overlaps(box, other, 0)),
    );
    if (place) {
      shown.set(candidate.id, place);
      area += size;
    }
  }
  return shown;
}

/** The ids of the labels `placeLabels` shows */
export const chooseLabels = (...args: Parameters<typeof placeLabels>): Set<string> => new Set(placeLabels(...args).keys());
