import { circlesAsOf, type TaggedItem } from './circles';
import { asOfOfDay, canSlide, dateOfDay, dayOfFraction, sliderRange } from './slider';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
const item = (id: string, savedAt: number, topic = 'T'): TaggedItem => ({ id, savedAt, topic, names: [] });

describe('sliderRange', () => {
  const now = at(2026, 12, 5);
  it('runs from the oldest tagged day to today', () => {
    const range = sliderRange([item('a', at(2026, 12, 1)), item('b', at(2026, 12, 3))], now)!;
    expect(range.days).toBe(4);
    expect(dateOfDay(range, 0)).toBe(at(2026, 12, 1, 0));
    expect(dateOfDay(range, 4)).toBe(at(2026, 12, 5, 0));
  });
  it('ignores untagged items and is null without tagged ones', () => {
    expect(sliderRange([item('a', at(2026, 1, 1), '')], now)).toBeNull();
    expect(sliderRange([], now)).toBeNull();
    expect(sliderRange([item('a', at(2026, 12, 3)), item('b', at(2026, 1, 1), '')], now)!.days).toBe(2);
  });
  it('cannot slide when everything was saved today', () => {
    expect(canSlide(sliderRange([item('a', at(2026, 12, 5, 1)), item('b', at(2026, 12, 5, 9))], now))).toBe(false);
    expect(canSlide(null)).toBe(false);
    expect(canSlide(sliderRange([item('a', at(2026, 12, 4))], now))).toBe(true);
  });
  it('counts whole days across a clock change', () => {
    expect(sliderRange([item('a', at(2026, 3, 1))], at(2026, 4, 1))!.days).toBe(31);
    expect(sliderRange([item('a', at(2026, 10, 1))], at(2026, 11, 15))!.days).toBe(45);
  });
});

describe('dayOfFraction', () => {
  const range = { first: at(2026, 12, 1, 0), days: 4 };
  it('rounds to the nearest day and stays inside the track', () => {
    expect([-0.5, 0, 0.12, 0.13, 0.5, 1, 2].map((f) => dayOfFraction(range, f))).toEqual([0, 0, 0, 1, 2, 4, 4]);
  });
});

describe('asOfOfDay', () => {
  const items = [item('a', at(2026, 12, 1, 0)), item('b', at(2026, 12, 1, 23)), item('c', at(2026, 12, 3)), item('d', at(2026, 12, 5, 23))];
  const range = sliderRange(items, at(2026, 12, 5, 12))!;
  const counts = Array.from({ length: range.days + 1 }, (_, day) => circlesAsOf(items, asOfOfDay(range, day))[0]?.count ?? 0);
  it('holds only the first day at the left end and every item at the right end', () => {
    expect(counts[0]).toBe(2);
    expect(counts[range.days]).toBe(4);
  });
  it('only grows to the right', () => {
    expect(counts).toEqual([2, 2, 3, 3, 4]);
  });
  it('is the very end of the day, and Infinity at the right end', () => {
    expect(asOfOfDay(range, 1)).toBe(at(2026, 12, 3, 0) - 1);
    expect(asOfOfDay(range, range.days)).toBe(Infinity);
  });
});

describe('functions the slider calls on the UI thread', () => {
  // A plain function called from a gesture callback throws on the UI thread and aborts the app. Only a worklet can be called there.
  it('dayOfFraction is a worklet', () => {
    expect((dayOfFraction as unknown as { __workletHash?: number }).__workletHash).toEqual(expect.any(Number));
  });
});
