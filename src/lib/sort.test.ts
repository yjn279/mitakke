import { SORT_ORDERS, sortItems } from './sort';

const item = (id: string, title: string, savedAt: number) => ({ id, title, text: '', domain: 'example.com', savedAt });
const ids = (items: { id: string }[]) => items.map((i) => i.id);

const items = [item('a', 'banana', 20), item('b', 'Apple', 30), item('c', '\u3042\u3044\u3046', 10), item('d', 'cherry', 40)];

describe('sortItems', () => {
  it('puts the newest first, or the oldest first', () => {
    expect(ids(sortItems(items, 'newest', 'en'))).toEqual(['d', 'b', 'a', 'c']);
    expect(ids(sortItems(items, 'oldest', 'en'))).toEqual(['c', 'a', 'b', 'd']);
  });

  it('sorts by title ignoring case, stably with Japanese and English mixed', () => {
    const order = ids(sortItems(items, 'title', 'en'));
    expect(order.indexOf('b')).toBeLessThan(order.indexOf('a'));
    expect(order.indexOf('a')).toBeLessThan(order.indexOf('d'));
    expect(ids(sortItems(items, 'title', 'ja'))).toEqual(['b', 'a', 'd', 'c']);
    expect(ids(sortItems([item('x', 'apple', 1), item('y', 'Banana', 2), item('z', 'Cherry', 3)], 'title', 'en'))).toEqual(['x', 'y', 'z']);
  });

  it('puts the newest first when titles are the same', () => {
    const same = [item('old', 'Same', 1), item('new', 'same', 2), item('mid', 'SAME', 1.5)];
    expect(ids(sortItems(same, 'title', 'en'))).toEqual(['new', 'mid', 'old']);
  });

  it('uses the shared text, then the domain, when there is no title', () => {
    const untitled = [
      { id: 'p', title: '', text: 'zebra', domain: 'a.com', savedAt: 1 },
      { id: 'q', title: '', text: '', domain: 'm.com', savedAt: 2 },
    ];
    expect(ids(sortItems(untitled, 'title', 'en'))).toEqual(['q', 'p']);
  });

  it.each(SORT_ORDERS)('gives the same result for the same input and leaves the input alone (%s)', (order) => {
    const copy = items.map((i) => ({ ...i }));
    const first = sortItems(items, order, 'en');
    expect(ids(sortItems(items, order, 'en'))).toEqual(ids(first));
    expect(items).toEqual(copy);
    expect(first).not.toBe(items);
  });
});
