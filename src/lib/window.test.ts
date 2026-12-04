import { assignColumns, estimateHeight } from './masonry';
import { layCards, visibleCards, windowBounds } from './window';

const SCREEN = 800;

/** Heights from 120 to 420, in a fixed pseudo-random order */
const heightsOf = (count: number) => Array.from({ length: count }, (_, i) => 120 + ((i * 7919) % 301));
const laidOf = (heights: number[]) => layCards(assignColumns(heights), heights);

describe('windowBounds', () => {
  it('always covers the screen and spans at most 3.5 screens', () => {
    for (let offset = 0; offset < 5000; offset += 37) {
      const { start, end } = windowBounds(offset, SCREEN);
      expect(start).toBeLessThanOrEqual(offset - SCREEN * 0.9);
      expect(end).toBeGreaterThanOrEqual(offset + SCREEN * 1.9);
      expect(end - start).toBeLessThanOrEqual(SCREEN * 3.5);
    }
  });

  it('stays the same within a step, so scrolling a little changes nothing', () => {
    expect(windowBounds(410, SCREEN)).toEqual(windowBounds(599, SCREEN));
    expect(windowBounds(600, SCREEN)).not.toEqual(windowBounds(599, SCREEN));
  });

  it('treats a bounce above the top as the top', () => {
    expect(windowBounds(-80, SCREEN)).toEqual(windowBounds(0, SCREEN));
  });
});

describe('layCards', () => {
  it('stacks each column from the top and reports the taller one', () => {
    const laid = layCards([[0, 2], [1]], [100, 50, 70]);
    expect(laid.columns[0]).toEqual([
      { index: 0, column: 0, top: 0, height: 100 },
      { index: 2, column: 0, top: 100, height: 70 },
    ]);
    expect(laid.columns[1]).toEqual([{ index: 1, column: 1, top: 0, height: 50 }]);
    expect(laid.total).toBe(170);
  });

  it('puts the cards where assignColumns puts them', () => {
    const heights = heightsOf(200);
    const laid = laidOf(heights);
    expect(laid.columns.map((cards) => cards.map((card) => card.index))).toEqual(assignColumns(heights));
  });

  it('is empty for no cards', () => {
    expect(laidOf([]).total).toBe(0);
  });
});

describe('visibleCards', () => {
  const heights = heightsOf(10000);
  const laid = laidOf(heights);
  const minHeight = Math.min(...heights);

  it('draws no more than the screen allows, however many cards there are', () => {
    const limit = 2 * (Math.ceil((SCREEN * 3.5) / minHeight) + 1);
    for (let offset = 0; offset < laid.total; offset += 9973) {
      expect(visibleCards(laid, windowBounds(offset, SCREEN)).length).toBeLessThanOrEqual(limit);
    }
  });

  it('draws every card that touches the screen, including those cut at either edge', () => {
    for (let offset = 0; offset < laid.total; offset += 1237) {
      const drawn = new Set(visibleCards(laid, windowBounds(offset, SCREEN)).map((card) => card.index));
      for (const card of [...laid.columns[0], ...laid.columns[1]]) {
        const touches = card.top < offset + SCREEN && card.top + card.height > offset;
        if (touches) expect(drawn.has(card.index)).toBe(true);
      }
    }
  });

  it('leaves out the cards far from the screen', () => {
    const drawn = visibleCards(laid, windowBounds(0, SCREEN)).map((card) => card.index);
    expect(drawn).not.toContain(9999);
    expect(drawn).toContain(0);
  });

  it('gives a card the same position whichever window it is drawn in', () => {
    const first = visibleCards(laid, windowBounds(20000, SCREEN));
    const second = visibleCards(laid, windowBounds(20300, SCREEN));
    const topOf = new Map(second.map((card) => [card.index, card]));
    const shared = first.filter((card) => topOf.has(card.index));
    expect(shared.length).toBeGreaterThan(0);
    for (const card of shared) expect(topOf.get(card.index)).toEqual(card);
  });

  it('draws nothing for an empty list', () => {
    expect(visibleCards(laidOf([]), windowBounds(0, SCREEN))).toEqual([]);
  });
});

describe('the layout of 10,000 cards', () => {
  it('is worked out within 50 ms from the heights, and in 200 ms with the heights', () => {
    const shape = (i: number) =>
      i % 3 === 0
        ? ({ kind: 'memo', title: `Memo ${i} ${'あ'.repeat(i % 40)}`, note: '' } as const)
        : ({ kind: 'photo', ratio: 0.6 + (i % 10) / 5, title: `Photo ${i} title of some length ${'x'.repeat(i % 50)}`, note: '' } as const);
    let begin = performance.now();
    const heights = Array.from({ length: 10000 }, (_, i) => estimateHeight(shape(i), 171));
    const heightsTime = performance.now() - begin;
    begin = performance.now();
    layCards(assignColumns(heights), heights);
    const placeTime = performance.now() - begin;
    expect(placeTime).toBeLessThan(50);
    expect(heightsTime + placeTime).toBeLessThan(200);
  });
});
