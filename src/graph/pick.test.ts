import { buildGraph } from './build';
import { boundsOf, clampScale, MAX_ZOOM, MIN_ZOOM, translateRange } from './fit';
import { itemFromUrl } from './fixtures';
import { emphasiseHub, emphasiseItems, hitTest, itemNodeId, type Target } from './pick';

const view = { scale: 2, x: 10, y: 20 };

describe('hitTest', () => {
  const targets: Target[] = [
    { id: 'a', x: 0, y: 0, radius: 4 },
    { id: 'b', x: 10, y: 0, radius: 4 },
    { id: 'far', x: 100, y: 100, radius: 8 },
  ];

  it('picks the node under the touch, using the screen position given by the view', () => {
    expect(hitTest(targets, 10, 20, view, 8)).toBe('a');
    expect(hitTest(targets, 30, 20, view, 8)).toBe('b');
    expect(hitTest(targets, 210, 220, view, 8)).toBe('far');
  });

  it('keeps the finger slop around the smallest dot (2 points)', () => {
    const dot: Target[] = [{ id: 'dot', x: 0, y: 0, radius: 1 }];
    expect(hitTest(dot, 10 + 1 + 14, 20, view, 14)).toBe('dot');
    expect(hitTest(dot, 10 + 1 + 14.5, 20, view, 14)).toBeNull();
  });

  it('picks nothing on empty space', () => {
    expect(hitTest(targets, 100, 300, view, 8)).toBeNull();
    expect(hitTest([], 0, 0, view, 8)).toBeNull();
  });

  it('allows the slop but not more', () => {
    expect(hitTest(targets.slice(0, 1), 10 + 4 + 8, 20, view, 8)).toBe('a');
    expect(hitTest(targets.slice(0, 1), 10 + 4 + 8.5, 20, view, 8)).toBeNull();
  });

  it('picks the nearest when nodes overlap, whatever the order', () => {
    // Touch at screen x = 24: node a is 14 away, node b (at screen x 30) is 6 away.
    expect(hitTest(targets, 24, 20, view, 12)).toBe('b');
    expect(hitTest([...targets].reverse(), 24, 20, view, 12)).toBe('b');
  });
});

describe('emphasis', () => {
  const graph = buildGraph([
    itemFromUrl('a', 'https://www.youtube.com/watch?v=aaaaaaaaaaa', 'One'),
    itemFromUrl('b', 'https://www.youtube.com/watch?v=bbbbbbbbbbb', 'One'),
    itemFromUrl('c', 'https://www.youtube.com/watch?v=ccccccccccc', 'Two'),
    itemFromUrl('d', 'https://x.com/jack/status/20'),
  ]);

  it('a hub brings its connected items and itself', () => {
    expect([...emphasiseHub(graph, 'author:youtube:one')].sort()).toEqual(['author:youtube:one', 'item:a', 'item:b']);
    expect([...emphasiseHub(graph, 'platform:x')].sort()).toEqual(['item:d', 'platform:x']);
  });

  it('matched items bring themselves and every hub they connect to', () => {
    const set = emphasiseItems(graph, new Set([itemNodeId('a'), itemNodeId('d')]));
    expect([...set].sort()).toEqual(['author:youtube:one', 'item:a', 'item:d', 'platform:x', 'platform:youtube']);
  });

  it('no matches emphasise nothing', () => {
    expect(emphasiseItems(graph, new Set()).size).toBe(0);
  });
});

describe('zoom and pan limits', () => {
  it('keeps the scale within the zoom range around the fitted scale', () => {
    expect(clampScale(0.01, 1.5)).toBeCloseTo(1.5 * MIN_ZOOM);
    expect(clampScale(1000, 1.5)).toBeCloseTo(1.5 * MAX_ZOOM);
    expect(clampScale(2, 1.5)).toBe(2);
  });

  it('keeps part of the graph on screen at every scale', () => {
    const bounds = boundsOf(new Map([['a', { x: -100, y: -50 }], ['b', { x: 100, y: 50 }]]));
    expect(bounds).toEqual({ minX: -100, maxX: 100, minY: -50, maxY: 50 });
    const size = { width: 390, height: 700 };
    for (const scale of [0.5, 1, 4]) {
      const range = translateRange(scale, bounds, size);
      expect(range.minX).toBeLessThanOrEqual(range.maxX);
      expect(range.minY).toBeLessThanOrEqual(range.maxY);
      // At the limits the graph's far edge is still inside the screen.
      expect(bounds.maxX * scale + range.minX).toBeGreaterThan(0);
      expect(bounds.minX * scale + range.maxX).toBeLessThan(size.width);
    }
  });
});
