import { buildGraph } from './build';
import { boundsOf, clampScale, coreBounds, fitToScreen, MIN_ZOOM, stretchToScreen, translateRange, type Size } from './fit';
import { labItems } from './fixtures';
import { layoutGraph, type Positions } from './layout';
import { stickerScale } from './stickers';

const SIZES = [10, 100, 1000, 10000];
const SCREEN: Size = { width: 390, height: 700 };
const MARGIN = 40;

describe.each(SIZES)('the first view of the first %i test items', (count) => {
  const positions = stretchToScreen(layoutGraph(buildGraph(labItems(count))), SCREEN, MARGIN);
  const fit = fitToScreen(positions, SCREEN, MARGIN);

  it('fits the overview: 99% of the nodes inside the margin, filling half of the free area', () => {
    const inside = [...positions.values()].filter((p) => {
      const x = p.x * fit.scale + fit.x;
      const y = p.y * fit.scale + fit.y;
      return x >= MARGIN - 0.001 && x <= SCREEN.width - MARGIN + 0.001 && y >= MARGIN - 0.001 && y <= SCREEN.height - MARGIN + 0.001;
    }).length;
    expect(inside / positions.size).toBeGreaterThanOrEqual(0.99);
    const core = coreBounds(positions);
    const area = ((core.maxX - core.minX) * fit.scale * (core.maxY - core.minY) * fit.scale) / ((SCREEN.width - 2 * MARGIN) * (SCREEN.height - 2 * MARGIN));
    expect(area).toBeGreaterThanOrEqual(0.5);
  });

  it('reaches the full sticker size at the largest zoom, keeps the smallest at 0.6, and pans over the whole graph', () => {
    expect(stickerScale(clampScale(Infinity, fit.scale))).toBe(1);
    expect(clampScale(0, fit.scale)).toBeCloseTo(fit.scale * MIN_ZOOM);
    const bounds = boundsOf(positions);
    const range = translateRange(fit.scale, bounds, SCREEN);
    // The overview position is inside the range, and so are positions that bring any corner of the graph on screen
    expect(fit.x).toBeGreaterThanOrEqual(range.minX);
    expect(fit.x).toBeLessThanOrEqual(range.maxX);
    expect(fit.y).toBeGreaterThanOrEqual(range.minY);
    expect(fit.y).toBeLessThanOrEqual(range.maxY);
    const far = translateRange(clampScale(Infinity, fit.scale), bounds, SCREEN);
    expect(far.maxX - far.minX).toBeGreaterThan((bounds.maxX - bounds.minX) * clampScale(Infinity, fit.scale));
  });
});

describe('the overview ignores strays', () => {
  it('fits the core when a few nodes are far away, and leaves the exact bounds for few nodes', () => {
    const core = Array.from({ length: 1000 }, (_, i): [string, { x: number; y: number }] => [`n${i}`, { x: (i % 40) * 10, y: Math.floor(i / 40) * 10 }]);
    const strayed: Positions = new Map([...core, ['far1', { x: 1e5, y: 1e5 }], ['far2', { x: -1e5, y: -1e5 }]]);
    const bounds = coreBounds(strayed);
    expect(bounds.maxX).toBeLessThan(1000);
    expect(bounds.minY).toBeGreaterThanOrEqual(0);
    expect(coreBounds(new Map(core.slice(0, 50)))).toEqual(boundsOf(new Map(core.slice(0, 50))));
  });
});
