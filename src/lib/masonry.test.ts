import { assignColumns, clampRatio, columnWidth, coverBox, estimateHeight, photoHeight, textLines, type CardShape } from './masonry';

const WIDTH = 171;
const memo = (title: string, note = ''): CardShape => ({ kind: 'memo', title, note });
const photo = (ratio: number, title = 'Title', note = ''): CardShape => ({ kind: 'photo', title, note, ratio });
const japanese = (length: number) => '\u3042'.repeat(length);

describe('clampRatio', () => {
  it('keeps a ratio within 1:2 to 3:1', () => {
    expect(clampRatio(100, 400)).toBe(0.5);
    expect(clampRatio(900, 100)).toBe(3);
    expect(clampRatio(1280, 928)).toBeCloseTo(1280 / 928);
  });

  it('treats a size of zero as square', () => {
    expect(clampRatio(0, 10)).toBe(1);
  });
});

describe('columnWidth', () => {
  it('splits what is left after the margins and the gap', () => {
    expect(columnWidth(400)).toBe(175);
  });
});

describe('textLines', () => {
  it('counts a full-width character as wider than a Latin one', () => {
    expect(textLines('a'.repeat(20), 16, 200, 10)).toBe(1);
    expect(textLines(japanese(20), 16, 200, 10)).toBe(2);
  });

  it('stops at the most lines allowed', () => {
    expect(textLines(japanese(500), 16, 100, 6)).toBe(6);
  });

  it('counts emoji and newlines without breaking', () => {
    expect(textLines('\u{1F600}\n\u{1F600}', 16, 200, 6)).toBe(2);
    expect(textLines('', 16, 200, 6)).toBe(1);
  });
});

describe('estimateHeight', () => {
  it('makes a tall photo taller than a wide one', () => {
    expect(estimateHeight(photo(0.5), WIDTH)).toBeGreaterThan(estimateHeight(photo(3), WIDTH));
    expect(photoHeight(WIDTH, 0.5)).toBe((WIDTH - 16) * 2);
  });

  it('makes a memo taller as its title gets longer, and stops at six lines', () => {
    const short = estimateHeight(memo(japanese(2)), WIDTH);
    const long = estimateHeight(memo(japanese(20)), WIDTH);
    const longer = estimateHeight(memo(japanese(400)), WIDTH);
    const longest = estimateHeight(memo(japanese(4000)), WIDTH);
    expect(long).toBeGreaterThan(short);
    expect(longer).toBeGreaterThan(long);
    expect(longest).toBe(longer);
  });

  it('measures English and Japanese by the same rule', () => {
    const english = estimateHeight(memo('word '.repeat(60)), WIDTH);
    const mixed = estimateHeight(memo(`${japanese(20)} mixed text ${japanese(20)}`), WIDTH);
    expect(english).toBeGreaterThan(estimateHeight(memo('word'), WIDTH));
    expect(mixed).toBeGreaterThan(estimateHeight(memo('word'), WIDTH));
  });

  it('adds the note about a failed fetch', () => {
    expect(estimateHeight(memo('a', 'note'), WIDTH)).toBeGreaterThan(estimateHeight(memo('a'), WIDTH));
    expect(estimateHeight(photo(1, 'a', 'note'), WIDTH)).toBeGreaterThan(estimateHeight(photo(1, 'a'), WIDTH));
  });
});

describe('assignColumns', () => {
  it('has two empty columns for no cards', () => {
    expect(assignColumns([])).toEqual([[], []]);
  });

  it('puts a single card on the left', () => {
    expect(assignColumns([100])).toEqual([[0], []]);
  });

  it('alternates when all cards are the same height', () => {
    expect(assignColumns([50, 50, 50, 50, 50])).toEqual([[0, 2, 4], [1, 3]]);
  });

  it('deals each card to the lower column, in order', () => {
    expect(assignColumns([300, 100, 100, 100, 100])).toEqual([[0, 4], [1, 2, 3]]);
  });

  it('is deterministic', () => {
    const heights = [120, 340, 90, 200, 150, 310, 80];
    expect(assignColumns(heights)).toEqual(assignColumns([...heights]));
  });

  it('keeps the bottoms within the tallest card', () => {
    let seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let round = 0; round < 50; round++) {
      const heights = Array.from({ length: 1 + Math.floor(next() * 40) }, () => 80 + next() * 400);
      const [left, right] = assignColumns(heights);
      const bottom = (column: number[]) => column.reduce((sum, i) => sum + heights[i], 0);
      expect(Math.abs(bottom(left) - bottom(right))).toBeLessThanOrEqual(Math.max(...heights));
      expect([...left, ...right].sort((a, b) => a - b)).toEqual(heights.map((_, i) => i));
    }
  });
});

describe('coverBox', () => {
  it('makes the short side the square and lets the long side overhang', () => {
    expect(coverBox(2, 32)).toEqual({ width: 64, height: 32 });
    expect(coverBox(0.5, 32)).toEqual({ width: 32, height: 64 });
    expect(coverBox(1, 32)).toEqual({ width: 32, height: 32 });
  });
});
