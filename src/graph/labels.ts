/** Chooses which hub labels to show so that they never overlap (pure). */

export type LabelCandidate = {
  id: string;
  /** The label's box on screen */
  left: number;
  top: number;
  width: number;
  height: number;
  /** Always shown (platform hubs) */
  required: boolean;
  /** Larger comes first among the optional ones (the number of connected items) */
  priority: number;
};

const GAP = 3;

const overlaps = (a: LabelCandidate, b: LabelCandidate) =>
  a.left < b.left + b.width + GAP &&
  b.left < a.left + a.width + GAP &&
  a.top < b.top + b.height + GAP &&
  b.top < a.top + a.height + GAP;

/**
 * The ids to show: every required label, then optional ones by priority while they fit without overlap
 * and, when `viewportWidth` is given, inside the screen's width.
 */
export function chooseLabels(candidates: LabelCandidate[], viewportWidth: number | null): Set<string> {
  const ordered = [...candidates].sort(
    (a, b) => Number(b.required) - Number(a.required) || b.priority - a.priority || (a.id < b.id ? -1 : 1),
  );
  const shown: LabelCandidate[] = [];
  for (const candidate of ordered) {
    const inside = viewportWidth === null || (candidate.left >= 0 && candidate.left + candidate.width <= viewportWidth);
    if (candidate.required || (inside && !shown.some((other) => overlaps(candidate, other)))) shown.push(candidate);
  }
  return new Set(shown.map((candidate) => candidate.id));
}
