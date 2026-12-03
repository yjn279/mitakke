import { snapshot, type Metrics } from './metrics';

jest.mock('expo-file-system', () => ({ File: jest.fn(), Paths: { document: '/documents' } }));

const KEYS = [
  'updatedAt', 'screen', 'items', 'layoutMs', 'firstDrawMs', 'dots', 'stickers', 'labels', 'heapMB', 'jsNativeMB',
  'frameP50Ms', 'frameP95Ms', 'frameMaxMs', 'frameCount', 'renders', 'error',
];

const measured: Metrics = {
  screen: 'graph', items: 1000, layoutMs: 850, firstDrawMs: 900, dots: 700, stickers: 40, labels: 9, heapMB: 31.5, jsNativeMB: 12.2,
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

describe('screenShown', () => {
  it('starts the frame values over and records the screen, keeping the layout values', () => {
    jest.resetModules();
    jest.doMock('expo-file-system', () => ({ File: jest.fn(() => ({ write: jest.fn() })), Paths: { document: '/documents' } }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const m = require('./metrics') as typeof import('./metrics');
    m.setMemorySource(() => ({ heapMB: null, jsNativeMB: null }));
    m.layoutStarted(10);
    m.layoutFinished();
    m.screenShown('graph');
    m.frameSample(1200);
    expect(m.getMetrics().frame).not.toBeNull();
    m.screenShown('cards');
    expect(m.getMetrics()).toMatchObject({ screen: 'cards', frame: null, items: 10 });
    m.frameSample(1200);
    expect(m.getMetrics().frame).toMatchObject({ count: 1 });
    expect(m.getMetrics().error).toBeNull();
  });
});

describe('entry points never throw', () => {
  const metricsModule = () => {
    jest.resetModules();
    jest.doMock('expo-file-system', () => ({ File: jest.fn(() => ({ write: jest.fn() })), Paths: { document: '/documents' } }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('./metrics') as typeof import('./metrics');
  };

  it('keeps memory fields null without an error when the engine reports none', () => {
    const m = metricsModule();
    m.setMemorySource(() => ({ heapMB: null, jsNativeMB: null }));
    m.layoutStarted(10);
    expect(() => m.layoutFinished()).not.toThrow();
    const state = m.getMetrics();
    expect(state.layoutMs).not.toBeNull();
    expect(state.heapMB).toBeNull();
    expect(state.jsNativeMB).toBeNull();
    expect(state.error).toBeNull();
  });

  it('records a failing collector in error instead of throwing', () => {
    const m = metricsModule();
    m.setMemorySource(() => {
      throw new Error('collector broke');
    });
    m.layoutStarted(10);
    expect(() => m.layoutFinished()).not.toThrow();
    expect(m.getMetrics().error).toBe('collector broke');
    expect(() => m.frameSample(1500)).not.toThrow();
  });

  it('records a layout end without a start', () => {
    const m = metricsModule();
    expect(() => m.layoutFinished()).not.toThrow();
    expect(m.getMetrics().error).toContain('without layoutStarted');
  });
});
