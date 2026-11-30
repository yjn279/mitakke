import { buildGraph } from './build';
import { boundsOf, fitToScreen, stretchToScreen } from './fit';
import { seedItems } from './fixtures';
import { layoutGraph } from './layout';
import { hitTest, type Target } from './pick';
import { HUB_TAG_RADIUS, pickHubTags, pickStickers, STICKER_LIMIT, STICKER_SIZE, stickerScale, stickerSize, stickerTilt } from './stickers';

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
  it('the limit is one constant, 60 or less', () => {
    expect(STICKER_LIMIT).toBeLessThanOrEqual(60);
  });

  it('draws every item as a sticker in the overview of 5 items, and none in the overview of 300', () => {
    const five = overview(5);
    expect(pickStickers(five.items, five.view, size)).toHaveLength(5);
    const many = overview(300);
    expect(pickStickers(many.items, many.view, size)).toEqual([]);
  });

  it('never exceeds the limit, whatever the input', () => {
    for (const count of [0, 1, 5, 44, 60, 61, 120, 300]) {
      const { items, view } = overview(count);
      for (const zoom of [0.5, 1, 2, 8]) {
        const picked = pickStickers(items, { ...view, scale: view.scale * zoom }, size);
        expect(picked.length).toBeLessThanOrEqual(STICKER_LIMIT);
      }
    }
    const crowded = Array.from({ length: 500 }, (_, i) => ({ id: `i${i}`, x: 0, y: 0 }));
    expect(pickStickers(crowded, { scale: 1, x: 100, y: 100 }, size)).toEqual([]);
    expect(pickStickers(crowded, { scale: 1, x: 100, y: 100 }, size, 500)).toHaveLength(500);
  });

  it('is empty when the items on screen are over the limit, and draws them once zoomed in so that few are on screen', () => {
    const { items, view } = overview(300);
    expect(pickStickers(items, view, size)).toEqual([]);
    const focus = items[0]!;
    const zoomed = { scale: view.scale * 8, x: size.width / 2 - focus.x * view.scale * 8, y: size.height / 2 - focus.y * view.scale * 8 };
    const picked = pickStickers(items, zoomed, size);
    expect(picked.length).toBeGreaterThan(0);
    expect(picked).toContain(focus.id);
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

  it('44 items in the overview are all stickers', () => {
    const { items, view } = overview(44);
    expect(pickStickers(items, view, size)).toHaveLength(44);
  });

  it('keeps the stickers of the overview of 44 items apart enough to read, and every hub as a tag', () => {
    const { items, hubs, view, positions } = overview(44);
    const distances = items.map((a) =>
      Math.min(...items.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.y - b.y) * view.scale)),
    );
    const sorted = distances.sort((a, b) => a - b);
    // Stickers are 38 points: most neighbours are about a sticker apart or more
    expect(sorted[Math.floor(sorted.length * 0.1)]!).toBeGreaterThan(STICKER_SIZE * 0.7);
    expect(pickHubTags(hubs, view, size)).toHaveLength(hubs.length);
    expect(boundsOf(positions).maxX).toBeGreaterThan(boundsOf(positions).minX);
  });

  it('draws no hub tags when more hubs than the limit are on screen', () => {
    const hubs = Array.from({ length: STICKER_LIMIT + 1 }, (_, i) => ({ id: `h${i}`, x: i, y: 0 }));
    expect(pickHubTags(hubs, { scale: 1, x: 0, y: 0 }, size)).toEqual([]);
  });
});

describe('sticker size and tilt', () => {
  it('shrinks with the zoom below 1:1 and never grows', () => {
    expect(stickerScale(0.5)).toBe(0.5);
    expect(stickerScale(1)).toBe(1);
    expect(stickerScale(8)).toBe(1);
    expect(stickerSize(8)).toBe(STICKER_SIZE);
    expect(stickerSize(0.5)).toBe(STICKER_SIZE / 2);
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
    expect(hitTest([tag], 100 + HUB_TAG_RADIUS * 0.25, 100, { scale: 0.25, x: 100, y: 100 }, 0)).toBe('h');
    expect(hitTest([tag], 100 + HUB_TAG_RADIUS * 0.25 + 1, 100, { scale: 0.25, x: 100, y: 100 }, 0)).toBeNull();
  });

  it('is half the drawn edge at every zoom, plus the slop and no more', () => {
    for (const scale of [0.25, 0.5, 1, 2, 8]) {
      const view = { scale, x: 100, y: 100 };
      const half = stickerSize(scale) / 2;
      expect(hitTest([sticker], 100 + half, 100, view, 0)).toBe('s');
      expect(hitTest([sticker], 100 + half + 0.5, 100, view, 0)).toBeNull();
      expect(hitTest([sticker], 100 + half + 14, 100, view, 14)).toBe('s');
    }
  });
});

