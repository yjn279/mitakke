/**
 * Measurements of the internal (lab) build. They are kept in memory (shown in the info sheet), written to the log with
 * the prefix `[graph-lab]`, and every second while the graph is open to `graph-lab-metrics.json` in the app's Documents.
 */
import { summarize, type FrameStats } from './frameStats';
import { writeMetrics } from './persist';

/** The screen whose frame intervals are being measured */
export type Screen = 'cards' | 'graph';

export type Metrics = {
  /** The screen the frame values belong to; null before any screen is measured */
  screen: Screen | null;
  /** Item nodes of the layout that is running or done */
  items: number | null;
  layoutMs: number | null;
  /** From the start of the layout to the first screen that draws something */
  firstDrawMs: number | null;
  dots: number | null;
  stickers: number | null;
  labels: number | null;
  /** JS heap in use */
  heapMB: number | null;
  /** Memory the JS engine holds outside its heap. The app's resident memory is read with `ps -o rss=`; JS cannot read it. */
  jsNativeMB: number | null;
  frame: FrameStats | null;
  /** Commits of the graph screen since the layout started */
  renders: number;
  /** Why a measurement failed; shown on screen and never hidden */
  error: string | null;
};

const EMPTY: Metrics = {
  screen: null,
  items: null,
  layoutMs: null,
  firstDrawMs: null,
  dots: null,
  stickers: null,
  labels: null,
  heapMB: null,
  jsNativeMB: null,
  frame: null,
  renders: 0,
  error: null,
};
let metrics: Metrics = EMPTY;
let startedAt: number | null = null;
let pending: number[] = [];
let pendingMs = 0;
const listeners = new Set<() => void>();
const dataListeners = new Set<() => void>();

function update(patch: Partial<Metrics>) {
  metrics = { ...metrics, ...patch };
  listeners.forEach((listener) => listener());
}

function log(message: string) {
  console.log(`[graph-lab] ${message}`);
}

const MB = (bytes: number) => Math.round((bytes / 1024 / 1024) * 10) / 10;

type MemoryStats = { heapMB: number | null; jsNativeMB: number | null };

/** The JS engine's memory, in MB. Release Hermes may not report it; then both are null (by design, not an error). */
function engineMemory(): MemoryStats {
  const hermes = (globalThis as { HermesInternal?: { getInstrumentedStats?: () => Record<string, number> } }).HermesInternal;
  let stats: Record<string, number> | undefined;
  try {
    stats = hermes?.getInstrumentedStats?.();
  } catch {
    stats = undefined;
  }
  if (!stats || typeof stats.js_heapSize !== 'number' || typeof stats.js_mallocSize !== 'number') {
    return { heapMB: null, jsNativeMB: null };
  }
  return { heapMB: MB(stats.js_heapSize), jsNativeMB: MB(stats.js_mallocSize) };
}

let memorySource: () => MemoryStats = engineMemory;
let memoryNoted = false;

/** Replaces where memory is read from (tests only). */
export function setMemorySource(source: () => MemoryStats) {
  memorySource = source;
  memoryNoted = false;
}

function memory(): MemoryStats {
  const stats = memorySource();
  if (stats.heapMB === null && !memoryNoted) {
    memoryNoted = true;
    log('JS memory is not reported by this engine; heapMB and jsNativeMB stay null');
  }
  return stats;
}

/** Everything the metrics file holds. Values not measured yet stay `null`; nothing is filled in. */
export function snapshot(m: Metrics, at: Date) {
  return {
    updatedAt: at.toISOString(),
    screen: m.screen,
    items: m.items,
    layoutMs: m.layoutMs,
    firstDrawMs: m.firstDrawMs,
    dots: m.dots,
    stickers: m.stickers,
    labels: m.labels,
    heapMB: m.heapMB,
    jsNativeMB: m.jsNativeMB,
    frameP50Ms: m.frame?.p50 ?? null,
    frameP95Ms: m.frame?.p95 ?? null,
    frameMaxMs: m.frame?.max ?? null,
    frameCount: m.frame?.count ?? null,
    renders: m.renders,
    error: m.error,
  };
}

/** A measurement failed: keep the message for the screen and the file, and log it. */
export function failed(e: unknown) {
  const message = e instanceof Error ? e.message : String(e);
  try {
    update({ error: message });
  } catch {
    // A listener failed; the log below still records the failure.
  }
  log(`ERROR ${message}`);
}

function persist() {
  try {
    writeMetrics(snapshot(metrics, new Date()));
  } catch (e) {
    failed(e);
  }
}

/** Lab code must never throw into the app: a failure is recorded in the metrics (screen and file) instead. */
function guarded<A extends unknown[]>(work: (...args: A) => void): (...args: A) => void {
  return (...args) => {
    try {
      work(...args);
    } catch (e) {
      failed(e);
    }
  };
}

export const layoutStarted = guarded((items: number) => {
  startedAt = performance.now();
  pending = [];
  pendingMs = 0;
  update({ ...EMPTY, items });
  log(`layout start items=${items}`);
});

export const layoutFinished = guarded(() => {
  if (startedAt === null) throw new Error('layoutFinished without layoutStarted');
  const layoutMs = Math.round(performance.now() - startedAt);
  update({ layoutMs, ...memory() });
  log(`layout done ms=${layoutMs}`);
  persist();
});

/** What the screen draws now. The first call with something drawn after a layout start gives the first-draw time. */
export const drawn = guarded((counts: { dots: number; stickers: number; labels: number }) => {
  const first = startedAt !== null && metrics.firstDrawMs === null && counts.dots + counts.stickers > 0;
  const firstDrawMs = first ? Math.round(performance.now() - startedAt!) : metrics.firstDrawMs;
  update({ ...counts, firstDrawMs });
  if (first) log(`first draw ms=${firstDrawMs}`);
  log(`drawn dots=${counts.dots} stickers=${counts.stickers} labels=${counts.labels}`);
});

/** A screen started to be measured: its frame values start over, the layout values stay. */
export const screenShown = guarded((screen: Screen) => {
  pending = [];
  pendingMs = 0;
  update({ screen, frame: null });
  log(`screen ${screen}`);
});

/** The graph screen committed once more. */
export const rendered = guarded(() => {
  update({ renders: metrics.renders + 1 });
});

/** One frame interval from the UI thread. Every second of frames is summarized, shown and written to the file. */
export const frameSample = guarded((interval: number) => {
  pending.push(interval);
  pendingMs += interval;
  if (pendingMs < 1000) return;
  const frame = summarize(pending);
  pending = [];
  pendingMs = 0;
  update({ frame, ...memory() });
  log(`frame ms p50=${frame.p50} p95=${frame.p95} max=${frame.max} n=${frame.count} heapMB=${metrics.heapMB} renders=${metrics.renders}`);
  persist();
});

export const getMetrics = () => metrics;

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The panel changed the saved items; the screen reloads them. */
export function dataChanged() {
  dataListeners.forEach((listener) => listener());
}

export function onDataChanged(listener: () => void): () => void {
  dataListeners.add(listener);
  return () => dataListeners.delete(listener);
}
