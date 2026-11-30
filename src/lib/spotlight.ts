export type Rect = { x: number; y: number; width: number; height: number };

/** A hole of the spotlight: left, top, width, height and corner radius. */
export type Hole = [number, number, number, number, number];

/** A hole `pad` larger than the rect on every side; a round one is fully rounded, otherwise the corners have `radius`. */
export function holeOf(rect: Rect, pad: number, round: boolean, radius: number): Hole {
  const width = rect.width + pad * 2;
  const height = rect.height + pad * 2;
  return [rect.x - pad, rect.y - pad, width, height, round ? Math.min(width, height) / 2 : radius];
}

/** Two holes in the order the animation reads them; a missing second hole shrinks to a point at the centre of the first. */
export function holesOf(first: Hole, second?: Hole): number[] {
  const rest: Hole = second ?? [first[0] + first[2] / 2, first[1] + first[3] / 2, 0, 0, 0];
  return [...first, ...rest];
}
