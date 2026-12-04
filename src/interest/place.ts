/** Where the circles of the interest map sit (pure). Positions come from the all-time counts and never move. */

export type Size = { width: number; height: number };
export type Point = { x: number; y: number };
/** A topic with its number of cards over all time */
export type TopicCount = { topic: string; count: number };

/** A box on screen, in points */
export type Box = { left: number; top: number; width: number; height: number };

export type Placement = {
  /** Centre of each topic's circle */
  positions: ReadonlyMap<string, Point>;
  /** Points of radius per square root of a count */
  unit: number;
};

export const LABEL_FONT_SIZE = 12;
export const LABEL_HEIGHT = 16;
/** Space between a circle and its label */
export const LABEL_GAP = 2;
export const LABEL_MAX_WIDTH = 120;
/** Free space kept around the map and between neighbours, in points */
export const MARGIN = 16;
const GAP = 6;
/** The least space between two circles, so the line joining them shows as a segment long enough to see and to touch */
export const CIRCLE_GAP = 22;
/** The smallest circle, so that a circle of one card can still be seen and touched */
export const MIN_RADIUS = 14;
/** The largest circle, as a share of the shorter side of the map */
const MAX_RADIUS_SHARE = 0.28;
const GRID = 5;
const SEARCH_STEPS = 14;

/** Radius of a circle holding `count` cards: proportional to the square root, so its area follows the count. */
export const radiusOf = (count: number, unit: number) => Math.max(MIN_RADIUS, unit * Math.sqrt(count));

/** The width a label takes, estimated from its characters (wide characters count double). It is also the label's cut-off width. */
export function labelWidth(text: string): number {
  let width = 6;
  for (const char of text) width += /[⺀-鿿＀-￯]/.test(char) ? LABEL_FONT_SIZE : LABEL_FONT_SIZE * 0.6;
  return Math.min(LABEL_MAX_WIDTH, Math.ceil(width));
}

/** The box of a label under the circle at `centre` with `radius` */
export function labelBox(topic: string, centre: Point, radius: number): Box {
  const width = labelWidth(topic);
  return { left: centre.x - width / 2, top: centre.y + radius + LABEL_GAP, width, height: LABEL_HEIGHT };
}

type Shape = { x: number; y: number; r: number; label: Box };

const gapBetween = (a: Box, b: Box) => Math.max(a.left - (b.left + b.width), b.left - (a.left + a.width), a.top - (b.top + b.height), b.top - (a.top + a.height));

/** Distance from the circle's centre to the box (0 inside) */
function distanceToBox(x: number, y: number, box: Box) {
  const dx = Math.max(box.left - x, 0, x - (box.left + box.width));
  const dy = Math.max(box.top - y, 0, y - (box.top + box.height));
  return Math.hypot(dx, dy);
}

/** Whether two circles-with-labels come closer than `CIRCLE_GAP` (circles) or `GAP` (labels) */
function collide(a: Shape, b: Shape): boolean {
  if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + CIRCLE_GAP) return true;
  if (distanceToBox(a.x, a.y, b.label) < a.r + GAP || distanceToBox(b.x, b.y, a.label) < b.r + GAP) return true;
  return gapBetween(a.label, b.label) < GAP;
}

const shapeAt = (topic: string, x: number, y: number, r: number): Shape => ({ x, y, r, label: labelBox(topic, { x, y }, r) });

/** Every grid point of the map, nearest the middle first (measured in the map's own proportions) */
function spotsOf(size: Size): Point[] {
  const spots: (Point & { cost: number })[] = [];
  for (let y = MARGIN; y <= size.height - MARGIN; y += GRID) {
    for (let x = MARGIN; x <= size.width - MARGIN; x += GRID) {
      spots.push({ x, y, cost: ((x - size.width / 2) / size.width) ** 2 + ((y - size.height / 2) / size.height) ** 2 });
    }
  }
  return spots.sort((a, b) => a.cost - b.cost || a.y - b.y || a.x - b.x);
}

/**
 * Packs the circles at `unit` from the middle outwards, biggest first. Each goes to the free spot nearest the middle. Null when one does not fit.
 */
function pack(sorted: TopicCount[], unit: number, size: Size, spots: readonly Point[]): Map<string, Point> | null {
  const placed: Shape[] = [];
  const positions = new Map<string, Point>();
  for (const { topic, count } of sorted) {
    const r = radiusOf(count, unit);
    const half = Math.max(r, labelWidth(topic) / 2);
    const minX = MARGIN + half;
    const maxX = size.width - MARGIN - half;
    const minY = MARGIN + r;
    const maxY = size.height - MARGIN - r - LABEL_GAP - LABEL_HEIGHT;
    if (minX > maxX || minY > maxY) return null;
    let best: Shape | null = null;
    for (const { x, y } of spots) {
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      const shape = shapeAt(topic, x, y, r);
      if (placed.some((other) => collide(shape, other))) continue;
      best = shape;
      break;
    }
    if (!best) return null;
    placed.push(best);
    positions.set(topic, { x: best.x, y: best.y });
  }
  return positions;
}

/**
 * The fixed centres of the circles, from every topic's all-time count. The unit is the largest at which all circles
 * and labels fit in `size` without touching. A circle drawn at a smaller count (earlier in time) stays inside its
 * place, so nothing moves or overlaps while the slider does. The same input gives the same result.
 * Throws when even the smallest circles do not fit (the map area is too small).
 */
export function placeCircles(counts: readonly TopicCount[], size: Size): Placement {
  const sorted = [...counts].sort((a, b) => b.count - a.count || (a.topic < b.topic ? -1 : a.topic > b.topic ? 1 : 0));
  if (sorted.length === 0) return { positions: new Map(), unit: 0 };
  const biggest = Math.sqrt(sorted[0]!.count);
  let high = (Math.min(size.width, size.height) * MAX_RADIUS_SHARE) / biggest;
  const spots = spotsOf(size);
  let best = pack(sorted, high, size, spots);
  if (best) return { positions: best, unit: high };
  let low = 0;
  best = pack(sorted, low, size, spots);
  if (!best) throw new Error(`The map area ${size.width}x${size.height} is too small for ${sorted.length} circles`);
  for (let step = 0; step < SEARCH_STEPS; step++) {
    const middle = (low + high) / 2;
    const found = pack(sorted, middle, size, spots);
    if (found) {
      low = middle;
      best = found;
    } else {
      high = middle;
    }
  }
  return { positions: best, unit: low };
}

/** The footprint of a circle drawn with `count` cards: the circle and the box of its label */
export function footprint(topic: string, centre: Point, count: number, unit: number): { circle: { x: number; y: number; r: number }; label: Box } {
  const r = radiusOf(count, unit);
  return { circle: { x: centre.x, y: centre.y, r }, label: labelBox(topic, centre, r) };
}

export const overlapping = (a: ReturnType<typeof footprint>, b: ReturnType<typeof footprint>) =>
  collide({ ...a.circle, label: a.label }, { ...b.circle, label: b.label });

