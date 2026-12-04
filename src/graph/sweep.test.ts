/** The same invariants at every number of items: nothing in the graph code knows how many items there are. */
import { buildGraph, type Graph } from './build';
import { levelOfDetail, LABEL_AREA_SHARE } from './detail';
import { itemSpacing } from './dots';
import { coreBounds, fitToScreen, MAX_FIT_SCALE, stretchToScreen, type Size } from './fit';
import { labItems } from './fixtures';
import { HUB_TABLE, specOf } from './hubs';
import { overlaps, type Box } from './labels';
import { layoutGraph } from './layout';
import type { ViewTransform } from './pick';
import { pickStickers, STICKER_BUDGET, stickerBox, stickerSize, TAG_BUDGET } from './stickers';

const COUNTS = [1, 2, 5, 10, 20, 44, 100, 300, 1000, 3000, 5000, 10000];
const MARGIN = 40;
const SCREENS: Size[] = [
  { width: 390, height: 700 },
  { width: 402, height: 874 },
];

type Hub = Extract<Graph['nodes'][number], { kind: 'hub' }>;
const nameOf = (hub: Hub) => (specOf(HUB_TABLE, hub.hubKind).byPlatform ? hub.platform : hub.label);
const measure = (hub: Hub) => ({ width: Math.min(150, nameOf(hub).length * 7 + 12), height: 21 });

const finite = (box: Box) => [box.left, box.top, box.width, box.height].every(Number.isFinite);
const pairs = (boxes: Box[]) => {
  let n = 0;
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlaps(boxes[i]!, boxes[j]!, 0)) n++;
  return n;
};
const zoomed = (view: ViewTransform, factor: number, size: Size): ViewTransform => ({
  scale: view.scale * factor,
  x: size.width / 2 - (size.width / 2 - view.x) * factor,
  y: size.height / 2 - (size.height / 2 - view.y) * factor,
});

describe.each(COUNTS)('the first %i test items', (count) => {
  const graph = buildGraph(labItems(count));
  const raw = layoutGraph(graph);

  it('lays out the same way twice, without NaN', () => {
    const again = layoutGraph(graph);
    for (const [id, p] of raw) {
      expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
      expect(again.get(id)).toEqual(p);
    }
    expect(raw.size).toBe(graph.nodes.length);
  });

  describe.each(SCREENS)('on a screen of $width x $height', (size) => {
    const positions = stretchToScreen(raw, size, MARGIN);
    const fit = fitToScreen(positions, size, MARGIN);
    const spacing = itemSpacing(graph.nodes.filter((n) => n.kind === 'item').map((n) => positions.get(n.id)!));

    it('fits the layout into the area, filling it along one side unless the fit is at its largest', () => {
      const { minX, maxX, minY, maxY } = coreBounds(positions);
      expect(Number.isFinite(fit.scale) && Number.isFinite(fit.x) && Number.isFinite(fit.y)).toBe(true);
      const left = minX * fit.scale + fit.x;
      const right = maxX * fit.scale + fit.x;
      const top = minY * fit.scale + fit.y;
      const bottom = maxY * fit.scale + fit.y;
      expect(left).toBeGreaterThanOrEqual(MARGIN - 1);
      expect(right).toBeLessThanOrEqual(size.width - MARGIN + 1);
      expect(top).toBeGreaterThanOrEqual(MARGIN - 1);
      expect(bottom).toBeLessThanOrEqual(size.height - MARGIN + 1);
      if (fit.scale < MAX_FIT_SCALE - 1e-9) {
        const fillsWidth = right - left >= (size.width - 2 * MARGIN) * 0.99;
        const fillsHeight = bottom - top >= (size.height - 2 * MARGIN) * 0.99;
        expect(fillsWidth || fillsHeight).toBe(true);
      }
    });

    describe.each([1, 3, 8])('at %i times the overview', (factor) => {
      const view = zoomed(fit, factor, size);
      const detail = levelOfDetail({ graph, positions, spacing, view, size, nameOf, measure });
      const stickerBoxes = detail.stickers.map((id) => stickerBox({ id, ...positions.get(id)! }, view));
      const labelBoxes = detail.labels.map(({ left, top, width, height }) => ({ left, top, width, height }));

      it('has no NaN', () => {
        for (const box of [...stickerBoxes, ...labelBoxes, ...detail.tags]) expect(finite(box)).toBe(true);
        for (const value of [detail.dotDiameter, detail.lineOpacity, detail.hubScale]) expect(Number.isFinite(value)).toBe(true);
      });

      it('has no label, tag or sticker over another', () => {
        expect(pairs(stickerBoxes)).toBe(0);
        expect(pairs(labelBoxes)).toBe(0);
        expect(pairs([...stickerBoxes, ...detail.tags])).toBe(0);
        expect(pairs([...labelBoxes, ...detail.tags])).toBe(0);
        expect(pairs([...labelBoxes, ...stickerBoxes])).toBe(0);
      });

      it('keeps within the budgets', () => {
        expect(detail.stickers.length).toBeLessThanOrEqual(STICKER_BUDGET);
        const optional = detail.tags.filter((tag) => !specOf(HUB_TABLE, (graph.nodes.find((n) => n.id === tag.id) as Hub).hubKind).required);
        expect(optional.length).toBeLessThanOrEqual(TAG_BUDGET);
        expect(labelBoxes.reduce((sum, box) => sum + box.width * box.height, 0)).toBeLessThanOrEqual(size.width * size.height * LABEL_AREA_SHARE);
      });
    });

    it('draws more stickers as the zoom rises, except for items leaving the screen, and never none', () => {
      const points = graph.nodes.filter((n) => n.kind === 'item').map((n) => ({ id: n.id, ...positions.get(n.id)! }));
      const onFit = points.map((p) => ({ id: p.id, x: p.x * fit.scale + fit.x, y: p.y * fit.scale + fit.y }));
      const focus = onFit.reduce((best, p) =>
        Math.hypot(p.x - size.width / 2, p.y - size.height / 2) < Math.hypot(best.x - size.width / 2, best.y - size.height / 2) ? p : best,
      );
      const onScreen = (view: ViewTransform) =>
        onFit.filter((p) => {
          const x = (p.x - fit.x) * (view.scale / fit.scale) + view.x;
          const y = (p.y - fit.y) * (view.scale / fit.scale) + view.y;
          const reach = (stickerSize(view.scale) * 1.1) / 2;
          return x >= -reach && x <= size.width + reach && y >= -reach && y <= size.height + reach;
        }).length;
      let previous = { stickers: 0, onScreen: 0 };
      for (let step = 0; step <= 20; step++) {
        const factor = Math.pow(8, step / 20);
        const view: ViewTransform = {
          scale: fit.scale * factor,
          x: focus.x - (focus.x - fit.x) * factor,
          y: focus.y - (focus.y - fit.y) * factor,
        };
        const now = { stickers: pickStickers(points, view, size).length, onScreen: onScreen(view) };
        expect(now.stickers).toBeGreaterThan(0);
        if (previous.stickers < STICKER_BUDGET && now.onScreen >= previous.onScreen) expect(now.stickers).toBeGreaterThanOrEqual(previous.stickers);
        previous = now;
      }
    });
  });
});
