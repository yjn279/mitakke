import { buildGraph } from './build';
import { fitToScreen, stretchToScreen } from './fit';
import { seedItems } from './fixtures';
import { layoutGraph } from './layout';
import { hitTest, type Target } from './pick';
import { HUB_TAG_RADIUS, pickHubTags, pickStickers, STICKER_BUDGET, STICKER_MIN_SIZE, STICKER_SIZE, stickerScale, stickerSize, stickerTilt, tagSize, type TagPoint } from './stickers';

const size = { width: 393, height: 560 };

/** The item positions of `count` seeded items, fitted to the screen the way the view starts */
function overview(count: number) {
  const graph = buildGraph(seedItems(count));
  const positions = stretchToScreen(layoutGraph(graph), size, 40);
  const view = fitToScreen(positions, size, 40);
  const items = graph.nodes.filter((n) => n.kind === 'item').map((n) => ({ id: n.id, ...positions.get(n.id)! }));
  const hubs = graph.nodes.filter((n) => n.kind === 'hub').map((n) => ({ id: n.id, ...positions.get(n.id)! }));
  return { items, hubs, view, positions };
}

describe('pickStickers', () => {
  it('the budget is one constant, 80', () => {
    expect(STICKER_BUDGET).toBe(80);
  });

  it('draws every item as a sticker in the overview of 5 items', () => {
    const five = overview(5);
    expect(pickStickers(five.items, five.view, size)).toHaveLength(5);
  });

  it('chooses the budget of stickers from a crowd, not none', () => {
    const { items, view } = overview(300);
    expect(pickStickers(items, view, size)).toHaveLength(STICKER_BUDGET);
    const crowded = Array.from({ length: 500 }, (_, i) => ({ id: `i${i}`, x: i * 50, y: 0 }));
    expect(pickStickers(crowded, { scale: 1, x: 0, y: 100 }, size)).toHaveLength(Math.floor((size.width + STICKER_SIZE / 2) / 50) + 1);
    expect(pickStickers(crowded, { scale: 1, x: 0, y: 100 }, size, 3)).toHaveLength(3);
  });

  it('never takes two that overlap, nor one that overlaps an avoided box', () => {
    const items = [
      { id: 'a', x: 100, y: 100 },
      { id: 'b', x: 105, y: 100 },
    ];
    expect(pickStickers(items, { scale: 1, x: 0, y: 0 }, size)).toHaveLength(1);
    const left = { left: 60, top: 60, width: 100, height: 100 };
    expect(pickStickers(items, { scale: 1, x: 0, y: 0 }, size, 80, [left])).toEqual([]);
  });

  it('leaves out the items off screen', () => {
    const items = [
      { id: 'in', x: 100, y: 100 },
      { id: 'edge', x: size.width + 10, y: 100 },
      { id: 'out', x: size.width + 200, y: 100 },
      { id: 'above', x: 100, y: -300 },
    ];
    const view = { scale: 1, x: 0, y: 0 };
    expect(pickStickers(items, view, size)).toEqual(['edge', 'in']);
    expect(pickStickers(items, { scale: 1, x: -150, y: 0 }, size)).toEqual(['edge']);
  });

  it('gives the same result for the same input, in id order', () => {
    const { items, view } = overview(44);
    const first = pickStickers(items, view, size);
    expect(pickStickers([...items].reverse(), view, size)).toEqual(first);
    expect(first).toEqual([...first].sort());
  });
});

describe('pickHubTags', () => {
  const tag = (id: string, x: number, required = false, priority = 1): TagPoint => ({ id, x, y: 100, width: 80, height: 28, required, priority });
  const view = { scale: 1, x: 0, y: 0 };

  it('takes every required hub on screen, even when they overlap', () => {
    expect(pickHubTags([tag('a', 100, true), tag('b', 110, true)], view, size).map((t) => t.id)).toEqual(['a', 'b']);
  });

  it('takes optional hubs by priority, and none that overlap or leave the screen', () => {
    const picked = pickHubTags([tag('low', 110, false, 1), tag('high', 100, false, 9), tag('out', 5, false, 5), tag('far', 300, false, 2)], view, size);
    expect(picked.map((t) => t.id)).toEqual(['high', 'far']);
  });

  it('stops at the budget for optional hubs only', () => {
    const hubs = Array.from({ length: 10 }, (_, i) => tag(`h${i}`, 50 + i * 90, i === 0, 1));
    expect(pickHubTags(hubs, { scale: 1, x: 0, y: 0 }, { width: 1000, height: 300 }, 3)).toHaveLength(4);
  });

  it('sizes a tag from its text', () => {
    expect(tagSize('日本語の名前', false).width).toBeGreaterThan(tagSize('abc', false).width);
    expect(tagSize('x'.repeat(100), false).width).toBe(170);
    expect(tagSize('youtube', true).height).toBeGreaterThan(tagSize('youtube', false).height);
  });
});

describe('sticker size and tilt', () => {
  it('follows the zoom between the smallest and the full size, and never leaves them', () => {
    expect(stickerScale(0.7)).toBe(0.7);
    expect(stickerScale(1)).toBe(1);
    expect(stickerScale(8)).toBe(1);
    expect(stickerSize(8)).toBe(STICKER_SIZE);
    expect(stickerSize(0.01)).toBe(STICKER_MIN_SIZE);
    expect(stickerSize(0.0001)).toBeGreaterThanOrEqual(22);
  });

  it('tilts within 5 degrees, the same for the same id, and not all the same', () => {
    const ids = Array.from({ length: 200 }, (_, i) => `item:${i}`);
    const tilts = ids.map(stickerTilt);
    for (const t of tilts) expect(Math.abs(t)).toBeLessThanOrEqual(5);
    expect(ids.map(stickerTilt)).toEqual(tilts);
    expect(new Set(tilts.map((t) => t.toFixed(2))).size).toBeGreaterThan(100);
    expect(Math.min(...tilts)).toBeLessThan(-3);
    expect(Math.max(...tilts)).toBeGreaterThan(3);
  });
});

describe('the touch area of a sticker matches the drawn size', () => {
  const sticker: Target = { id: 's', x: 0, y: 0, radius: STICKER_SIZE / 2, shrinks: true };

  it('a hub tag shrinks the same way', () => {
    const tag: Target = { id: 'h', x: 0, y: 0, radius: HUB_TAG_RADIUS, shrinks: true };
    const small = stickerScale(0.7);
    expect(hitTest([tag], 100 + HUB_TAG_RADIUS * small - 0.01, 100, { scale: 0.7, x: 100, y: 100 }, 0)).toBe('h');
    expect(hitTest([tag], 100 + HUB_TAG_RADIUS * small + 1, 100, { scale: 0.7, x: 100, y: 100 }, 0)).toBeNull();
  });

  it('is half the drawn edge at every zoom, plus the slop and no more', () => {
    for (const scale of [0.05, 0.25, 0.5, 0.7, 1, 2, 8]) {
      const view = { scale, x: 100, y: 100 };
      const half = stickerSize(scale) / 2;
      expect(hitTest([sticker], 100 + half, 100, view, 0)).toBe('s');
      expect(hitTest([sticker], 100 + half + 0.5, 100, view, 0)).toBeNull();
      expect(hitTest([sticker], 100 + half + 14, 100, view, 14)).toBe('s');
    }
  });
});

