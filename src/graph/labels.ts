/** Chooses which hub labels to show so that they never overlap (pure). */

/** A box on screen, in points */
export type Box = { left: number; top: number; width: number; height: number };

export type LabelCandidate = Box & {
  id: string;
  /** Always shown (platform hubs) */
  required: boolean;
  /** Larger comes first among the optional ones (the number of connected items) */
  priority: number;
};

const GAP = 3;

/** Whether two boxes come within `gap` of each other */
export const overlaps = (a: Box, b: Box, gap: number = GAP) =>
  a.left < b.left + b.width + gap && b.left < a.left + a.width + gap && a.top < b.top + b.height + gap && b.top < a.top + a.height + gap;

/**
 * The ids to show: every required label, then optional ones by priority while they fit without overlapping
 * each other or an `obstacle` (a sticker, a tag), inside the screen's width when `viewportWidth` is given, and
 * while the labels together cover no more than `maxArea` (square points).
 */
export function chooseLabels(
  candidates: LabelCandidate[],
  viewportWidth: number | null,
  obstacles: Box[] = [],
  maxArea: number = Infinity,
): Set<string> {
  const ordered = [...candidates].sort(
    (a, b) => Number(b.required) - Number(a.required) || b.priority - a.priority || (a.id < b.id ? -1 : 1),
  );
  const shown: LabelCandidate[] = [];
  let area = 0;
  for (const candidate of ordered) {
    const inside = viewportWidth === null || (candidate.left >= 0 && candidate.left + candidate.width <= viewportWidth);
    const room =
      inside &&
      area + candidate.width * candidate.height <= maxArea &&
      !shown.some((other) => overlaps(candidate, other)) &&
      !obstacles.some((other) => overlaps(candidate, other, 0));
    if (candidate.required || room) {
      shown.push(candidate);
      area += candidate.width * candidate.height;
    }
  }
  return new Set(shown.map((candidate) => candidate.id));
}
