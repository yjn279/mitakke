import { circlesAsOf, type TaggedItem } from './circles';

const item = (id: string, savedAt: number, topic: string, names: string[] = []): TaggedItem => ({ id, savedAt, topic, names });

const ITEMS = [
  item('a', 100, '宇宙', ['NASA', 'Mars']),
  item('b', 200, '宇宙', ['NASA']),
  item('c', 300, '料理', ['肉じゃが']),
  item('d', 400, '宇宙', ['Mars', 'NASA']),
  item('e', 500, '', []),
];

describe('circlesAsOf', () => {
  it('counts the cards of each topic and leaves out items without a topic', () => {
    const circles = circlesAsOf(ITEMS, 1000);
    expect(circles.map((c) => [c.topic, c.count])).toEqual([
      ['宇宙', 3],
      ['料理', 1],
    ]);
  });

  it('lists names most cards first, equal counts by name', () => {
    const [space, food] = circlesAsOf(ITEMS, 1000);
    expect(space.names).toEqual([
      { name: 'NASA', count: 3 },
      { name: 'Mars', count: 2 },
    ]);
    expect(food.names).toEqual([{ name: '肉じゃが', count: 1 }]);
    expect(circlesAsOf([item('x', 1, 't', ['b', 'a', 'c']), item('y', 2, 't', ['c'])], 10)[0].names.map((n) => n.name)).toEqual(['c', 'a', 'b']);
  });

  it('counts a name once per card', () => {
    expect(circlesAsOf([item('x', 1, 't', ['A', 'A'])], 10)[0].names).toEqual([{ name: 'A', count: 1 }]);
  });

  it('lists cards newest first, equal times by id', () => {
    expect(circlesAsOf(ITEMS, 1000)[0].cards.map((c) => c.id)).toEqual(['d', 'b', 'a']);
    expect(circlesAsOf([item('b', 1, 't'), item('a', 1, 't')], 1)[0].cards.map((c) => c.id)).toEqual(['a', 'b']);
  });

  it('is cumulative: moving the date forward only adds circles and never lowers a count', () => {
    let previous = new Map<string, number>();
    for (let asOf = 0; asOf <= 600; asOf += 50) {
      const now = new Map(circlesAsOf(ITEMS, asOf).map((c) => [c.topic, c.count]));
      for (const [topic, count] of previous) expect(now.get(topic) ?? 0).toBeGreaterThanOrEqual(count);
      expect(now.size).toBeGreaterThanOrEqual(previous.size);
      previous = now;
    }
  });

  it('includes an item saved exactly at the date and none after it', () => {
    expect(circlesAsOf(ITEMS, 99)).toEqual([]);
    expect(circlesAsOf(ITEMS, 100)[0].cards.map((c) => c.id)).toEqual(['a']);
  });

  it('gives the same result for the same input, whatever the order of the items', () => {
    expect(circlesAsOf([...ITEMS].reverse(), 1000)).toEqual(circlesAsOf(ITEMS, 1000));
  });

  it('does not change its input', () => {
    const copy = JSON.parse(JSON.stringify(ITEMS));
    circlesAsOf(ITEMS, 1000);
    expect(ITEMS).toEqual(copy);
  });

  it('derives 10,000 items within 100 ms', () => {
    const many = Array.from({ length: 10000 }, (_, i) => item(`i${i}`, i, `t${i % 25}`, [`n${i % 300}`, `m${i % 7}`, `k${i % 40}`]));
    let best = Infinity;
    for (let run = 0; run < 3; run++) {
      const start = performance.now();
      circlesAsOf(many, 9999);
      best = Math.min(best, performance.now() - start);
    }
    expect(best).toBeLessThanOrEqual(100);
  });
});
