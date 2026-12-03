import { snapshot, type Metrics } from './metrics';

jest.mock('expo-file-system', () => ({ File: jest.fn(), Paths: { document: '/documents' } }));

const KEYS = [
  'updatedAt', 'items', 'layoutMs', 'firstDrawMs', 'dots', 'stickers', 'labels', 'heapMB', 'jsNativeMB',
  'frameP50Ms', 'frameP95Ms', 'frameMaxMs', 'frameCount', 'renders', 'error',
];

const measured: Metrics = {
  items: 1000, layoutMs: 850, firstDrawMs: 900, dots: 700, stickers: 40, labels: 9, heapMB: 31.5, jsNativeMB: 12.2,
  frame: { p50: 16.7, p95: 18, max: 40.1, count: 60 }, renders: 2, error: null,
};

describe('snapshot', () => {
  it('has every measurement', () => {
    const json = snapshot(measured, new Date('2026-12-04T00:00:00Z'));
    expect(Object.keys(json).sort()).toEqual([...KEYS].sort());
    expect(json).toMatchObject({ layoutMs: 850, stickers: 40, frameP50Ms: 16.7, frameP95Ms: 18, frameMaxMs: 40.1, renders: 2 });
  });

  it('leaves what is not measured as null instead of filling in 0', () => {
    const json = snapshot({ ...measured, layoutMs: null, firstDrawMs: null, heapMB: null, frame: null }, new Date(0));
    expect(json.layoutMs).toBeNull();
    expect(json.firstDrawMs).toBeNull();
    expect(json.heapMB).toBeNull();
    expect(json.frameP95Ms).toBeNull();
    expect(JSON.parse(JSON.stringify(json))).toHaveProperty('frameMaxMs', null);
  });
});
