import { HUB_TABLE, hubDiameter, labelPriority, specOf } from './hubs';

describe('hub table', () => {
  it('gives each kind a row, and an unknown kind fails', () => {
    for (const kind of ['platform', 'author', 'domain']) expect(specOf(HUB_TABLE, kind)).toBe(HUB_TABLE[kind as keyof typeof HUB_TABLE]);
    expect(() => specOf(HUB_TABLE, 'topic')).toThrow('Unknown hub kind: topic');
  });

  it('the size grows with the connections, within the row range', () => {
    const spec = { ...HUB_TABLE.author, diameter: { min: 8, max: 20 } };
    const sizes = [1, 3, 30, 300, 1000, 100000].map((degree) => hubDiameter(spec, degree));
    expect(sizes[0]).toBe(8);
    expect(sizes[sizes.length - 1]).toBe(20);
    sizes.slice(1).forEach((size, i) => expect(size).toBeGreaterThanOrEqual(sizes[i]));
  });

  it('a broader tier comes first among labels, then the hub with more items', () => {
    const broad = labelPriority(HUB_TABLE.platform, 5);
    const narrow = labelPriority(HUB_TABLE.author, 5000);
    expect(broad).toBeGreaterThan(narrow);
    expect(labelPriority(HUB_TABLE.author, 9)).toBeGreaterThan(labelPriority(HUB_TABLE.author, 3));
    expect(labelPriority(HUB_TABLE.author, 7)).toBe(labelPriority(HUB_TABLE.domain, 7));
  });
});
