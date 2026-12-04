/** How a line is shown and touched on the map (pure) */
import type { Circle, TaggedItem } from './circles';
import type { Line } from './lines';

/** Every line has this width, in points; only the opacity tells the strength */
export const LINE_WIDTH = 2;
/** A line can be touched this far from its centre line on either side, in points */
export const MIN_LINE_HIT_HALF_WIDTH = 22;

/** Opacity by the number of cards involved, in steps: 1, 2, 3 to 4, 5 to 9, 10 or more */
const STEPS: readonly (readonly [minWeight: number, opacity: number])[] = [
  [10, 0.85],
  [5, 0.65],
  [3, 0.48],
  [2, 0.34],
  [0, 0.2],
];

export function opacityOfWeight(weight: number): number {
  return STEPS.find(([min]) => weight >= min)![1];
}

export type Segment = { key: string; ax: number; ay: number; bx: number; by: number };

/** Distance from point (x, y) to the segment */
export function distanceToSegment(s: Segment, x: number, y: number): number {
  const dx = s.bx - s.ax;
  const dy = s.by - s.ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / lengthSquared));
  return Math.hypot(s.ax + t * dx - x, s.ay + t * dy - y);
}

/** The key of the nearest segment within `halfWidth` of the point, or null */
export function hitSegment(segments: readonly Segment[], x: number, y: number, halfWidth: number): string | null {
  let best: string | null = null;
  let bestDistance = Infinity;
  for (const s of segments) {
    const distance = distanceToSegment(s, x, y);
    if (distance > halfWidth) continue;
    if (distance < bestDistance || (distance === bestDistance && best !== null && s.key < best)) {
      best = s.key;
      bestDistance = distance;
    }
  }
  return best;
}

export const lineKey = (line: Pick<Line, 'a' | 'b'>) => JSON.stringify([line.a, line.b]);

/** The sheet's content for a line, in the shape of a circle: the cards of the line as of the date (newest first), with no names to narrow by. */
export function lineCircle(line: Line, circles: readonly Circle[]): Circle {
  const involved = new Set(line.cardIds);
  const cards: TaggedItem[] = [];
  for (const circle of circles) if (circle.topic === line.a || circle.topic === line.b) for (const card of circle.cards) if (involved.has(card.id)) cards.push(card);
  cards.sort((x, y) => y.savedAt - x.savedAt || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  return { topic: lineKey(line), count: cards.length, names: [], cards };
}
