/** The part of the list that is drawn, in the same units as the card positions */
export type Bounds = { start: number; end: number };

/** Where one card sits: its item position, column, and top edge */
export type Placed = { index: number; column: 0 | 1; top: number; height: number };

export type Laid = {
  /** Every card, grouped by column and in top-to-bottom order */
  columns: [Placed[], Placed[]];
  /** The height of the taller column */
  total: number;
};

/** The scroll offset is rounded down to a multiple of this share of the screen, so that the drawn cards change only now and then. */
const STEP = 0.25;
/** How far beyond the screen, above and below, cards are drawn (in screens) */
const OVERSCAN = 1;

/**
 * The span of the list to draw for a scroll offset and a screen height.
 * It always covers the screen and is at most 3.25 screens tall.
 */
export function windowBounds(offset: number, screenHeight: number): Bounds {
  const step = screenHeight * STEP;
  const base = step > 0 ? Math.floor(Math.max(0, offset) / step) * step : 0;
  return { start: base - screenHeight * OVERSCAN, end: base + step + screenHeight * (1 + OVERSCAN) };
}

/** Gives each card its column and top edge, from the columns of `assignColumns` and the height of each card */
export function layCards(columns: [number[], number[]], heights: number[]): Laid {
  let total = 0;
  const placed = columns.map((positions, side) => {
    let top = 0;
    const cards = positions.map((index) => {
      const card: Placed = { index, column: side as 0 | 1, top, height: heights[index] };
      top += heights[index];
      return card;
    });
    total = Math.max(total, top);
    return cards;
  }) as [Placed[], Placed[]];
  return { columns: placed, total };
}

/** The cards of one column that overlap the span, found by bisection */
function inColumn(cards: Placed[], { start, end }: Bounds): Placed[] {
  let low = 0;
  let high = cards.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (cards[mid].top + cards[mid].height > start) high = mid;
    else low = mid + 1;
  }
  let last = low;
  while (last < cards.length && cards[last].top < end) last += 1;
  return cards.slice(low, last);
}

/** The cards to draw: those of either column that overlap the span */
export function visibleCards(laid: Laid, bounds: Bounds): Placed[] {
  return [...inColumn(laid.columns[0], bounds), ...inColumn(laid.columns[1], bounds)];
}
