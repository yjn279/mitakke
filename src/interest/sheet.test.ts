import { circlesAsOf, type TaggedItem } from './circles';
import { sheetData } from './sheet';

const DAY = 86_400_000;
const item = (id: string, day: number, names: string[], topic = 'Space'): TaggedItem => ({ id, savedAt: day * DAY, topic, names });
const items = [item('a', 1, ['NASA', 'Mars']), item('b', 2, ['NASA']), item('c', 3, ['Moon']), item('d', 4, ['Mars'], 'Food')];
const circleAt = (asOf: number) => circlesAsOf(items, asOf * DAY).find((c) => c.topic === 'Space');

describe('sheetData', () => {
  it('lists the names most cards first and all cards newest first when no name is chosen', () => {
    const data = sheetData(circleAt(10), null);
    expect(data.chips).toEqual([
      { name: 'NASA', count: 2 },
      { name: 'Mars', count: 1 },
      { name: 'Moon', count: 1 },
    ]);
    expect(data.cards.map((c) => c.id)).toEqual(['c', 'b', 'a']);
    expect(data.name).toBeNull();
  });

  it('narrows to the cards carrying the chosen name, and the count equals the chip count', () => {
    const data = sheetData(circleAt(10), 'NASA');
    expect(data.cards.map((c) => c.id)).toEqual(['b', 'a']);
    expect(data.cards).toHaveLength(data.chips.find((c) => c.name === 'NASA')!.count);
    expect(data.name).toBe('NASA');
  });

  it('follows the date: a name with no card yet is treated as none, and the cards are only those up to the date', () => {
    const data = sheetData(circleAt(2), 'Moon');
    expect(data.name).toBeNull();
    expect(data.cards.map((c) => c.id)).toEqual(['b', 'a']);
  });

  it('returns nothing for a circle with no card yet', () => {
    expect(sheetData(circleAt(0), 'NASA')).toEqual({ chips: [], name: null, cards: [] });
  });

  it('does not change its input', () => {
    const circle = circleAt(10)!;
    const copy = JSON.stringify(circle);
    sheetData(circle, 'NASA');
    expect(JSON.stringify(circle)).toBe(copy);
  });
});
