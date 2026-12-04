/** Chooses which hub labels to show so that they never overlap (pure). */

/** A box on screen, in points */
export type Box = { left: number; top: number; width: number; height: number };
/** A box that may say what it is (a tag, say), so that a label that cannot be placed can name what is in its way */
export type NamedBox = Box & { id?: string };

export type LabelCandidate = Box & {
  id: string;
  /** Always shown (platform hubs) */
  required: boolean;
  /** Larger comes first among the optional ones (the number of connected items) */
  priority: number;
  /** Other places the label may take when its own box does not fit, in order of preference */
  alternatives?: () => Box[];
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
  obstacles: NamedBox[] = [],
  maxArea: number = Infinity,
  /** Receives, for each optional label left out, why (only when given) */
  skipped?: Map<string, string>,
): Map<string, Box> {
  const ordered = [...candidates].sort(
    (a, b) => Number(b.required) - Number(a.required) || b.priority - a.priority || (a.id < b.id ? -1 : 1),
  );
  const shown = new Map<string, Box>();
  const taken: NamedBox[] = [];
  let area = 0;
  for (const candidate of ordered) {
    const size = candidate.width * candidate.height;
    if (candidate.required) {
      shown.set(candidate.id, candidate);
      taken.push({ ...candidate, id: candidate.id });
      area += size;
      continue;
    }
    if (area + size > maxArea) {
      skipped?.set(candidate.id, 'budget: the labels already cover the most area allowed');
      continue;
    }
    const places = [candidate, ...(candidate.alternatives?.() ?? [])];
    // Only what lies near any of the places can block one: look at that much of the screen, not all of it
    const near = {
      left: Math.min(...places.map((box) => box.left)),
      top: Math.min(...places.map((box) => box.top)),
      right: Math.max(...places.map((box) => box.left + box.width)),
      bottom: Math.max(...places.map((box) => box.top + box.height)),
    };
    const nearby = {
      left: near.left,
      top: near.top,
      width: near.right - near.left,
      height: near.bottom - near.top,
    };
    const takenNear = taken.filter((other) => overlaps(nearby, other));
    const obstaclesNear = obstacles.filter((other) => overlaps(nearby, other, 0));
    const place = places.find(
      (box) =>
        (viewportWidth === null || (box.left >= 0 && box.left + box.width <= viewportWidth)) &&
        !takenNear.some((other) => overlaps(box, other)) &&
        !obstaclesNear.some((other) => overlaps(box, other, 0)),
    );
    if (place) {
      shown.set(candidate.id, place);
      taken.push({ ...place, id: candidate.id });
      area += size;
    } else if (skipped) {
      const blocker = (box: Box) =>
        viewportWidth !== null && (box.left < 0 || box.left + box.width > viewportWidth)
          ? 'outside the screen width'
          : `collision with ${[...takenNear, ...obstaclesNear].find((other) => overlaps(box, other, takenNear.includes(other) ? GAP : 0))?.id ?? 'a sticker'}`;
      skipped.set(candidate.id, `${blocker(places[0]!)} (all ${places.length} places blocked)`);
    }
  }
  return shown;
}

/** The ids of the labels `placeLabels` shows */
export const chooseLabels = (...args: Parameters<typeof placeLabels>): Set<string> => new Set(placeLabels(...args).keys());
