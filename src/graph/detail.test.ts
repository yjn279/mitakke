import { buildGraph, type Graph } from './build';
import { levelOfDetail, LABEL_AREA_SHARE } from './detail';
import { DOT_MAX, DOT_MIN, dotDiameter, itemSpacing, LINE_MIN_OPACITY, lineOpacity } from './dots';
import { clampScale, fitToScreen, stretchToScreen, type Size } from './fit';
import { itemFromUrl, labItems } from './fixtures';
import { HUB_TABLE, specOf } from './hubs';
import { overlaps, type Box } from './labels';
import { layoutGraph, type Positions } from './layout';
import type { ViewTransform } from './pick';
import { pickStickers, STICKER_BUDGET, STICKER_MIN_SIZE, STICKER_SIZE, stickerBox, stickerSize } from './stickers';

const SIZES = [10, 100, 1000, 10000];
const SCREEN: Size = { width: 390, height: 700 };
const MARGIN = 40;

type Hub = Extract<Graph['nodes'][number], { kind: 'hub' }>;
const nameOf = (hub: Hub) => (specOf(HUB_TABLE, hub.hubKind).byPlatform ? hub.platform : hub.label);
/** A label of 12 pt text: Japanese characters are as wide as tall, others 0.6 of it, and a label is at most 150 wide */
const measure = (hub: Hub) => {
  let em = 0;
  for (const char of nameOf(hub)) em += (char.codePointAt(0) ?? 0) > 0x2e7f ? 1 : 0.6;
  return { width: Math.min(150, em * 12), height: 15 };
};

const scenes = new Map<number, ReturnType<typeof scene>>();
function scene(count: number) {
  const graph = buildGraph(labItems(count));
  const positions: Positions = stretchToScreen(layoutGraph(graph), SCREEN, MARGIN);
  const fit = fitToScreen(positions, SCREEN, MARGIN);
  const spacing = itemSpacing(graph.nodes.filter((n) => n.kind === 'item').map((n) => positions.get(n.id)!));
  return { graph, positions, fit, spacing };
}
const sceneOf = (count: number) => {
  if (!scenes.has(count)) scenes.set(count, scene(count));
  return scenes.get(count)!;
};

/** The view `factor` times as close as `view`, about the point (cx, cy) of the screen */
const zoomed = (view: ViewTransform, factor: number, cx = SCREEN.width / 2, cy = SCREEN.height / 2): ViewTransform => ({
  scale: view.scale * factor,
  x: cx - (cx - view.x) * factor,
  y: cy - (cy - view.y) * factor,
});

/** The overview, 3 times, 8 times, and the largest zoom */
function viewsOf(count: number): [string, ViewTransform][] {
  const { fit } = sceneOf(count);
  const max = clampScale(Infinity, fit.scale);
  return [
    ['overview', fit],
    ['3x', zoomed(fit, 3)],
    ['8x', zoomed(fit, 8)],
    ['max', zoomed(fit, max / fit.scale)],
  ];
}

const detailAt = (count: number, view: ViewTransform) => {
  const { graph, positions, spacing } = sceneOf(count);
  return levelOfDetail({ graph, positions, spacing, view, size: SCREEN, nameOf, measure });
};

function overlapPairs(boxes: Box[]): number {
  let pairs = 0;
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlaps(boxes[i]!, boxes[j]!, 0)) pairs++;
  return pairs;
}

describe.each(SIZES)('the view of the first %i test items', (count) => {
  const { graph, positions, fit } = sceneOf(count);

  describe.each(viewsOf(count))('at %s', (_name, view) => {
    const detail = detailAt(count, view);
    const stickerBoxes = detail.stickers.map((id) => stickerBox({ id, ...positions.get(id)! }, view));

    it('draws stickers that do not overlap, between 22 and 38 points, within the budget', () => {
      expect(overlapPairs(stickerBoxes)).toBe(0);
      expect(detail.stickers.length).toBeLessThanOrEqual(STICKER_BUDGET);
      const edge = stickerSize(view.scale);
      expect(edge).toBeGreaterThanOrEqual(STICKER_MIN_SIZE);
      expect(edge).toBeLessThanOrEqual(STICKER_SIZE);
    });

    it('draws no label, tag or sticker over another', () => {
      const labelBoxes = detail.labels.map(({ left, top, width, height }) => ({ left, top, width, height }));
      expect(overlapPairs(labelBoxes)).toBe(0);
      const optionalTags = detail.tags.filter((tag) => !specOf(HUB_TABLE, (graph.nodes.find((n) => n.id === tag.id) as Hub).hubKind).required);
      expect(overlapPairs(optionalTags)).toBe(0);
      expect(overlapPairs([...stickerBoxes, ...detail.tags])).toBe(0);
      expect(overlapPairs([...labelBoxes, ...detail.tags])).toBe(0);
      expect(overlapPairs([...labelBoxes, ...stickerBoxes])).toBe(0);
    });

    it('keeps the labels inside the screen and within a quarter of its area', () => {
      let area = 0;
      for (const label of detail.labels) {
        expect(label.left).toBeGreaterThanOrEqual(0);
        expect(label.left + label.width).toBeLessThanOrEqual(SCREEN.width);
        area += label.width * label.height;
      }
      expect(area).toBeLessThanOrEqual(SCREEN.width * SCREEN.height * LABEL_AREA_SHARE);
    });

    it('tags every platform hub that is on screen, and no hub twice', () => {
      const tagged = new Set(detail.tags.map((tag) => tag.id));
      expect(tagged.size).toBe(detail.tags.length);
      for (const node of graph.nodes) {
        if (node.kind !== 'hub' || !specOf(HUB_TABLE, node.hubKind).required) continue;
        const at = positions.get(node.id)!;
        const x = at.x * view.scale + view.x;
        const y = at.y * view.scale + view.y;
        if (x > 0 && x < SCREEN.width && y > 0 && y < SCREEN.height) expect(tagged.has(node.id)).toBe(true);
      }
      expect(detail.labels.some((label) => tagged.has(label.id))).toBe(false);
    });

    it('draws dots within 2 and 6.4 points and lines no fainter than the floor', () => {
      expect(detail.dotDiameter).toBeGreaterThanOrEqual(DOT_MIN);
      expect(detail.dotDiameter).toBeLessThanOrEqual(DOT_MAX);
      expect(detail.lineOpacity).toBeGreaterThanOrEqual(LINE_MIN_OPACITY);
      expect(detail.lineOpacity).toBeLessThanOrEqual(1);
    });
  });

  it('shows the hub names readably in the overview and some of them when zoomed to 3 times', () => {
    const overview = detailAt(count, fit);
    expect(overview.tags.length + overview.labels.length).toBeGreaterThan(0);
    const three = detailAt(count, zoomed(fit, 3));
    if (count >= 100) expect(three.tags.length + three.labels.length).toBeGreaterThan(0);
    expect(three.stickers.length).toBeGreaterThan(0);
  });

  it('has stickers at the overview, and none of the item counts changes the rule', () => {
    expect(detailAt(count, fit).stickers.length).toBeGreaterThan(0);
  });

  it('increases the stickers as the zoom rises, except for items leaving the screen, and never falls to none', () => {
    // Zoom about the item nearest the middle of the screen, so that the items around it stay in view
    const points = graph.nodes.filter((n) => n.kind === 'item').map((n) => ({ id: n.id, ...positions.get(n.id)! }));
    const items = points.map((p) => ({ id: p.id, x: p.x * fit.scale + fit.x, y: p.y * fit.scale + fit.y }));
    const focus = items.reduce((best, p) => (Math.hypot(p.x - SCREEN.width / 2, p.y - SCREEN.height / 2) < Math.hypot(best.x - SCREEN.width / 2, best.y - SCREEN.height / 2) ? p : best));
    const onScreen = (view: ViewTransform) =>
      items.filter((p) => {
        const x = (p.x - fit.x) * (view.scale / fit.scale) + view.x;
        const y = (p.y - fit.y) * (view.scale / fit.scale) + view.y;
        // A sticker that is partly in counts, so the reach is half its box
        const reach = (stickerSize(view.scale) * 1.1) / 2;
        return x >= -reach && x <= SCREEN.width + reach && y >= -reach && y <= SCREEN.height + reach;
      }).length;
    let previous = { stickers: 0, onScreen: 0 };
    let drops = 0;
    for (let step = 0; step <= 40; step++) {
      const view = zoomed(fit, Math.pow(8, step / 40), focus.x, focus.y);
      const now = { stickers: pickStickers(points, view, SCREEN).length, onScreen: onScreen(view) };
      expect(now.stickers).toBeGreaterThan(0);
      // Fewer stickers happen only when fewer items are on screen, or the budget was reached
      if (now.stickers < previous.stickers && previous.stickers < STICKER_BUDGET && now.onScreen >= previous.onScreen) drops++;
      previous = now;
    }
    expect(drops).toBe(0);
  });
});

describe('dots and lines', () => {
  it('a dot grows with the gap to its neighbours, within the limits', () => {
    let previous = 0;
    for (let spacing = 0; spacing <= 30; spacing += 0.5) {
      const diameter = dotDiameter(spacing);
      expect(diameter).toBeGreaterThanOrEqual(previous);
      expect(diameter).toBeGreaterThanOrEqual(2);
      expect(diameter).toBeLessThanOrEqual(6.4);
      previous = diameter;
    }
    expect(dotDiameter(Infinity)).toBe(6.4);
  });

  it('lines get fainter as they get denser, down to the floor', () => {
    let previous = 2;
    for (let density = 0; density <= 5000; density += 25) {
      const opacity = lineOpacity(density);
      expect(opacity).toBeLessThanOrEqual(previous);
      expect(opacity).toBeGreaterThanOrEqual(0.04);
      previous = opacity;
    }
    expect(lineOpacity(0)).toBe(1);
    expect(lineOpacity(1e9)).toBe(0.04);
  });

  it.each(SIZES)('the overview of %i items has dots that leave paper between them and lines that do not cover it', (count) => {
    const detail = detailAt(count, sceneOf(count).fit);
    expect(detail.dotDiameter).toBeLessThanOrEqual(Math.max(DOT_MIN, (sceneOf(count).spacing * sceneOf(count).fit.scale) / 2));
    if (count >= 1000) expect(detail.lineOpacity).toBeLessThan(0.3);
  });

  it('finds the middle neighbour distance of evenly spaced points', () => {
    const points = Array.from({ length: 100 }, (_, i) => ({ x: (i % 10) * 7, y: Math.floor(i / 10) * 7 }));
    expect(itemSpacing(points)).toBeCloseTo(7);
    expect(itemSpacing([{ x: 1, y: 1 }])).toBe(Infinity);
  });
});

describe('the heaviest hubs are named first, whatever their kind', () => {
  it('a hub in the middle of a crowd of stickers still gets its label', () => {
    // 60 items of one site pile on the hub; each of two lighter hubs has 2 items
    const items = [
      ...Array.from({ length: 60 }, (_, i) => ({ ...itemFromUrl(`w${i}`, `https://ja.wikipedia.org/wiki/${i}`), site: 'Wikipedia' })),
      ...Array.from({ length: 2 }, (_, i) => itemFromUrl(`o${i}`, `https://other.example.com/${i}`)),
    ];
    const graph = buildGraph(items);
    const positions = stretchToScreen(layoutGraph(graph), SCREEN, MARGIN);
    const fit = fitToScreen(positions, SCREEN, MARGIN);
    const spacing = itemSpacing(graph.nodes.filter((n) => n.kind === 'item').map((n) => positions.get(n.id)!));
    const detail = levelOfDetail({ graph, positions, spacing, view: fit, size: SCREEN, nameOf, measure, explain: true });
    const wikipedia = graph.nodes.find((n) => n.kind === 'hub' && n.hubKind === 'domain' && n.label === 'Wikipedia')!;
    expect([...detail.tags.map((t) => t.id), ...detail.labels.map((l) => l.id)]).toContain(wikipedia.id);
    expect(detail.unlabelled.has(wikipedia.id)).toBe(false);
  });
});
