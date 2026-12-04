import { circlesAsOf, type TaggedItem } from './circles';
import { footprint, LABEL_GAP, LABEL_HEIGHT, MARGIN, overlapping, placeCircles, radiusOf, type Size, type TopicCount } from './place';

const TOPICS = [
  '宇宙・科学', '音楽', '料理・グルメ', '自然・アウトドア', '美術・デザイン', 'AI・テクノロジー', 'スポーツ', '健康・運動',
  'お金・経済', '旅行', '歴史', '社会・ニュース', 'ファッション・美容', '仕事・キャリア', '本・読書', '映画・ドラマ', 'ゲーム',
  '住まい・暮らし', '教育・学習', '乗り物', '動物・ペット', '家族・子育て', '政治', '法律', 'Photography and Art Direction',
];

/** Counts that differ a lot: 1, 2, 4, ... and one very large circle */
const counts = (n: number): TopicCount[] =>
  TOPICS.slice(0, n).map((topic, i) => ({ topic, count: i === 0 ? 10000 : 1 + ((i * 7) % 13) ** 2 }));

const SIZES: Size[] = [
  { width: 390, height: 560 },
  { width: 375, height: 520 },
  { width: 820, height: 600 },
];

describe('placeCircles', () => {
  it.each(SIZES)('keeps 1 to 25 topics apart and on screen at %j', (size) => {
    for (let n = 1; n <= 25; n++) {
      const { positions, unit } = placeCircles(counts(n), size);
      expect(positions.size).toBe(n);
      const shapes = counts(n).map(({ topic, count }) => ({ topic, ...footprint(topic, positions.get(topic)!, count, unit) }));
      for (const [i, a] of shapes.entries()) {
        expect(a.circle.x - a.circle.r).toBeGreaterThanOrEqual(MARGIN - 1e-6);
        expect(a.circle.x + a.circle.r).toBeLessThanOrEqual(size.width - MARGIN + 1e-6);
        expect(a.label.left).toBeGreaterThanOrEqual(MARGIN - 1e-6);
        expect(a.label.left + a.label.width).toBeLessThanOrEqual(size.width - MARGIN + 1e-6);
        expect(a.circle.y - a.circle.r).toBeGreaterThanOrEqual(MARGIN - 1e-6);
        expect(a.label.top + a.label.height).toBeLessThanOrEqual(size.height - MARGIN + 1e-6);
        for (const b of shapes.slice(i + 1)) expect(overlapping(a, b)).toBe(false);
      }
    }
  });

  it.each(SIZES)('leaves 20 points or more of line between neighbouring circles at %j', (size) => {
    const { positions, unit } = placeCircles(counts(22), size);
    const shapes = counts(22).map(({ topic, count }) => ({ ...positions.get(topic)!, r: radiusOf(count, unit) }));
    for (const [i, a] of shapes.entries()) {
      for (const b of shapes.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r).toBeGreaterThanOrEqual(20);
    }
  });

  it('gives the same placement for the same input, whatever its order', () => {
    const size = SIZES[0]!;
    const input = counts(12);
    const first = placeCircles(input, size);
    const second = placeCircles([...input].reverse(), size);
    expect([...second.positions]).toEqual(expect.arrayContaining([...first.positions]));
    expect(second.unit).toBe(first.unit);
    expect(placeCircles(input, size)).toEqual(first);
  });

  it('sizes circles by the square root of the count', () => {
    expect(radiusOf(400, 5) / radiusOf(100, 5)).toBeCloseTo(2, 5);
    expect(placeCircles([{ topic: '音楽', count: 9 }], SIZES[0]!).unit).toBeGreaterThan(0);
  });

  it('keeps every circle in place and clear of the others at every slider position', () => {
    const size = SIZES[0]!;
    const day = 86_400_000;
    const items: TaggedItem[] = [];
    for (let i = 0; i < 400; i++) {
      items.push({ id: `i${i}`, savedAt: (i % 90) * day, topic: TOPICS[(i * i) % 9]!, names: [] });
    }
    const all = circlesAsOf(items, Infinity).map(({ topic, count }) => ({ topic, count }));
    const { positions, unit } = placeCircles(all, size);
    for (let d = 0; d <= 90; d += 3) {
      const now = circlesAsOf(items, d * day);
      expect(placeCircles(all, size).positions).toEqual(positions);
      const shapes = now.map(({ topic, count }) => footprint(topic, positions.get(topic)!, count, unit));
      for (const [i, a] of shapes.entries()) {
        expect(a.label.top + a.label.height).toBeLessThanOrEqual(size.height - MARGIN + 1e-6);
        for (const b of shapes.slice(i + 1)) expect(overlapping(a, b)).toBe(false);
      }
    }
  });

  it('returns nothing for no topics and fails for an area that is too small', () => {
    expect(placeCircles([], SIZES[0]!).positions.size).toBe(0);
    expect(() => placeCircles(counts(25), { width: 100, height: 100 })).toThrow('too small');
  });

  it('is quick enough for 25 topics', () => {
    const start = performance.now();
    placeCircles(counts(25), SIZES[0]!);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('keeps the label below the circle', () => {
    const { circle, label } = footprint('音楽', { x: 100, y: 100 }, 4, 10);
    expect(label.top).toBe(circle.y + circle.r + LABEL_GAP);
    expect(label.height).toBe(LABEL_HEIGHT);
  });
});
