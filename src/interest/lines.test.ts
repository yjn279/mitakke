import type { TaggedItem } from './circles';
import { linesAsOf, normalizeName } from './lines';

const item = (id: string, savedAt: number, topic: string, names: string[] = []): TaggedItem => ({ id, savedAt, topic, names });

describe('linesAsOf', () => {
  it('links two topics that both have a card with the same name', () => {
    const lines = linesAsOf([item('1', 1, '宇宙', ['NASA']), item('2', 2, '科学', ['NASA'])], 10);
    expect(lines).toEqual([{ a: '宇宙', b: '科学', cardIds: ['2', '1'], weight: 2 }]);
  });

  it('makes no line when the name is on one side only, or inside one topic', () => {
    expect(linesAsOf([item('1', 1, '宇宙', ['NASA']), item('2', 2, '科学', ['ESA'])], 10)).toEqual([]);
    expect(linesAsOf([item('1', 1, '宇宙', ['NASA']), item('2', 2, '宇宙', ['NASA'])], 10)).toEqual([]);
  });

  it('does not translate: Mars and 火星 are not linked', () => {
    expect(linesAsOf([item('1', 1, '宇宙', ['Mars']), item('2', 2, '科学', ['火星'])], 10)).toEqual([]);
  });

  it('treats NASA, ＮＡＳＡ and nasa as one name', () => {
    expect(normalizeName('ＮＡＳＡ')).toBe(normalizeName('nasa'));
    const lines = linesAsOf([item('1', 1, '宇宙', ['NASA']), item('2', 2, '科学', ['ＮＡＳＡ']), item('3', 3, '仕事', ['nasa'])], 10);
    expect(lines.map((l) => [l.a, l.b, l.weight])).toEqual([
      ['仕事', '宇宙', 2],
      ['仕事', '科学', 2],
      ['宇宙', '科学', 2],
    ]);
  });

  it('counts each card once even when it shares several names, and the weight is the number of cards involved', () => {
    const lines = linesAsOf(
      [item('1', 1, 'A', ['x', 'y']), item('2', 2, 'A', ['x']), item('3', 3, 'B', ['x', 'y']), item('4', 4, 'B', ['z'])],
      10,
    );
    expect(lines).toEqual([{ a: 'A', b: 'B', cardIds: ['3', '2', '1'], weight: 3 }]);
  });

  it('leaves out items without a topic and items after the date', () => {
    const items = [item('1', 1, 'A', ['x']), item('2', 5, 'B', ['x']), item('3', 2, '', ['x'])];
    expect(linesAsOf(items, 4)).toEqual([]);
    expect(linesAsOf(items, 5)).toHaveLength(1);
  });

  it('is cumulative: lines and weights only grow as the date moves forward', () => {
    const items = [item('1', 1, 'A', ['x']), item('2', 2, 'B', ['x']), item('3', 3, 'C', ['x']), item('4', 4, 'B', ['x'])];
    let previous = new Map<string, number>();
    for (let asOf = 0; asOf <= 5; asOf++) {
      const now = new Map(linesAsOf(items, asOf).map((l) => [`${l.a}|${l.b}`, l.weight]));
      for (const [key, weight] of previous) expect(now.get(key) ?? 0).toBeGreaterThanOrEqual(weight);
      previous = now;
    }
    expect(previous.size).toBe(3);
  });

  it('gives the same result for the same input, whatever the order, and does not change it', () => {
    const items = [item('1', 1, 'A', ['x']), item('2', 2, 'B', ['x', 'y']), item('3', 3, 'C', ['y'])];
    const copy = JSON.parse(JSON.stringify(items));
    expect(linesAsOf([...items].reverse(), 10)).toEqual(linesAsOf(items, 10));
    expect(items).toEqual(copy);
  });

  it('returns an empty list for no items or no shared names', () => {
    expect(linesAsOf([], 10)).toEqual([]);
    expect(linesAsOf([item('1', 1, 'A')], 10)).toEqual([]);
  });

  it('derives 10,000 items within 100 ms', () => {
    const many = Array.from({ length: 10000 }, (_, i) => item(`i${i}`, i, `t${i % 25}`, [`n${i % 300}`, `m${i % 7}`, `k${i % 40}`]));
    let best = Infinity;
    for (let run = 0; run < 5; run++) {
      const start = performance.now();
      linesAsOf(many, 9999);
      best = Math.min(best, performance.now() - start);
    }
    expect(best).toBeLessThanOrEqual(100);
  });
});
