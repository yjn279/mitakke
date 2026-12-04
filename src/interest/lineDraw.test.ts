import type { Circle, TaggedItem } from './circles';
import { distanceToSegment, hitSegment, lineCircle, opacityOfWeight, type Segment } from './lineDraw';
import { linesAsOf } from './lines';

const seg = (key: string, ax: number, ay: number, bx: number, by: number): Segment => ({ key, ax, ay, bx, by });

describe('opacityOfWeight', () => {
  it('steps up with the number of cards and stays visible', () => {
    const values = Array.from({ length: 30 }, (_, i) => opacityOfWeight(i + 1));
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThanOrEqual(values[i - 1]);
    expect(new Set(values).size).toBe(5);
    expect(values[0]).toBeGreaterThan(0.1);
    expect(values[29]).toBeLessThanOrEqual(1);
    expect([opacityOfWeight(3), opacityOfWeight(4)]).toEqual([opacityOfWeight(3), opacityOfWeight(3)]);
  });
});

describe('segment hit test', () => {
  it('measures the distance to the segment, to its ends beyond them', () => {
    const s = seg('s', 0, 0, 100, 0);
    expect(distanceToSegment(s, 50, 10)).toBe(10);
    expect(distanceToSegment(s, 130, 40)).toBe(50);
    expect(distanceToSegment(seg('p', 5, 5, 5, 5), 8, 9)).toBe(5);
  });

  it('hits a thin line from a finger away, and misses beyond the minimum width', () => {
    const lines = [seg('s', 0, 0, 100, 0)];
    expect(hitSegment(lines, 50, 20, 22)).toBe('s');
    expect(hitSegment(lines, 50, 23, 22)).toBeNull();
    expect(hitSegment(lines, 125, 0, 22)).toBeNull();
  });

  it('picks the nearest of two crossing lines', () => {
    const lines = [seg('h', 0, 0, 100, 0), seg('v', 50, -50, 50, 50)];
    expect(hitSegment(lines, 48, 10, 22)).toBe('v');
    expect(hitSegment(lines, 60, 3, 22)).toBe('h');
  });
});

describe('lineCircle', () => {
  const item = (id: string, savedAt: number, topic: string, names: string[]): TaggedItem => ({ id, savedAt, topic, names });
  it('holds exactly the cards that make the weight, newest first', () => {
    const items = [item('1', 1, 'A', ['x']), item('2', 2, 'A', ['q']), item('3', 3, 'B', ['x']), item('4', 4, 'C', ['x'])];
    const circles: Circle[] = [
      { topic: 'A', count: 2, names: [], cards: [items[1], items[0]] },
      { topic: 'B', count: 1, names: [], cards: [items[2]] },
      { topic: 'C', count: 1, names: [], cards: [items[3]] },
    ];
    const line = linesAsOf(items, 10).find((l) => l.a === 'A' && l.b === 'B')!;
    const sheet = lineCircle(line, circles);
    expect(sheet.cards.map((c) => c.id)).toEqual(['3', '1']);
    expect(sheet.cards).toHaveLength(line.weight);
    expect(sheet.names).toEqual([]);
  });
});
