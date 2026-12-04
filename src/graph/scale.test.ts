import { buildGraph } from './build';
import { hubDotDiameter, hubDotScale, itemSpacing, SPRITE_DISC, spriteScale } from './dots';
import { levelOfDetail } from './detail';
import { fitToScreen, stretchToScreen, type Size } from './fit';
import { labItems } from './fixtures';
import { layoutGraph, startLayout } from './layout';
import { pickHubTags, pickStickers } from './stickers';

const SCREEN: Size = { width: 390, height: 700 };

describe('hub dots in a crowd', () => {
  it('shrink as hubs get closer, within the smallest dot and full size', () => {
    expect(hubDotScale(Infinity)).toBe(1);
    expect(hubDotScale(0)).toBeCloseTo(2 / 16);
    expect(hubDotScale(10)).toBeLessThan(hubDotScale(20));
    expect(hubDotDiameter(11, 1)).toBe(11);
    expect(hubDotDiameter(11, 0.1)).toBe(2);
    expect(hubDotDiameter(11, 0.5)).toBe(5.5);
  });
});

describe('dot sprites', () => {
  it('scale the sprite disc to the wanted diameter', () => {
    expect(spriteScale(SPRITE_DISC)).toBe(1);
    expect(spriteScale(6)).toBeCloseTo(6 / SPRITE_DISC);
  });
});

describe('a layout whose earlier positions share no node with it', () => {
  it('is computed as a first layout: the hubs are placed first', () => {
    const graph = buildGraph(labItems(100));
    const stranger = new Map([['nobody', { x: 0, y: 0 }]]);
    const run = startLayout(graph, stranger);
    run.step(Infinity);
    expect(run.stats().hubTicks).toBeGreaterThan(0);
  });
});

describe('required tags that meet', () => {
  it('both stay, and the second moves below the first', () => {
    const hub = (id: string, x: number) => ({ id, x, y: 100, width: 80, height: 30, required: true, priority: 1 });
    const tags = pickHubTags([hub('a', 100), hub('b', 110)], { scale: 1, x: 0, y: 0 }, SCREEN);
    expect(tags).toHaveLength(2);
    const [first, second] = tags;
    expect(first!.shift).toBe(0);
    expect(second!.top).toBeGreaterThanOrEqual(first!.top + first!.height);
    expect(second!.shift).toBeGreaterThan(0);
  });
});

describe('the work of one drawing at 10,000 items (Node)', () => {
  const graph = buildGraph(labItems(10000));
  const positions = stretchToScreen(layoutGraph(graph), SCREEN, 40);
  const fit = fitToScreen(positions, SCREEN, 40);
  const items = graph.nodes.filter((node) => node.kind === 'item').map((node) => ({ id: node.id, ...positions.get(node.id)! }));
  const timed = (work: () => void) => {
    const start = performance.now();
    work();
    return performance.now() - start;
  };

  it('spacing, sticker choice and the choice of labels each take 50 ms or less', () => {
    expect(timed(() => itemSpacing(items))).toBeLessThanOrEqual(50);
    expect(timed(() => pickStickers(items, fit, SCREEN))).toBeLessThanOrEqual(50);
    const spacing = itemSpacing(items);
    expect(
      timed(() =>
        levelOfDetail({ graph, positions, spacing, view: fit, size: SCREEN, nameOf: (hub) => hub.label, measure: (hub) => ({ width: hub.label.length * 7, height: 14 }) }),
      ),
    ).toBeLessThanOrEqual(50);
  });
});
