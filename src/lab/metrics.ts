/**
 * Measurements of the internal (lab) build. They are kept in memory (shown in the info sheet), written to the log with
 * the prefix `[graph-lab]`, and every second while the graph is open to `graph-lab-metrics.json` in the app's Documents.
 */
import { summarize, type FrameStats } from './frameStats';
import { writeMetrics } from './persist';

export type Metrics = {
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

/** The JS engine's memory, in MB. Throws when the engine does not report it. */
function memory(): { heapMB: number; jsNativeMB: number } {
  const stats = (globalThis as { HermesInternal?: { getInstrumentedStats?: () => Record<string, number> } }).HermesInternal?.getInstrumentedStats?.();
  if (!stats || typeof stats.js_heapSize !== 'number' || typeof stats.js_mallocSize !== 'number') {
    throw new Error('The JS engine does not report its memory');
  }
  return { heapMB: MB(stats.js_heapSize), jsNativeMB: MB(stats.js_mallocSize) };
}

/** Everything the metrics file holds. Values not measured yet stay `null`; nothing is filled in. */
export function snapshot(m: Metrics, at: Date) {
  return {
    updatedAt: at.toISOString(),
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
  update({ error: message });
  log(`ERROR ${message}`);
}

function persist() {
  try {
    writeMetrics(snapshot(metrics, new Date()));
  } catch (e) {
    failed(e);
  }
}

export function layoutStarted(items: number) {
  startedAt = performance.now();
  pending = [];
  pendingMs = 0;
  update({ ...EMPTY, items });
  log(`layout start items=${items}`);
}

export function layoutFinished() {
  if (startedAt === null) throw new Error('layoutFinished without layoutStarted');
  const layoutMs = Math.round(performance.now() - startedAt);
  update({ layoutMs, ...memory() });
  log(`layout done ms=${layoutMs}`);
  persist();
}

/** What the screen draws now. The first call with something drawn after a layout start gives the first-draw time. */
export function drawn(counts: { dots: number; stickers: number; labels: number }) {
  const first = startedAt !== null && metrics.firstDrawMs === null && counts.dots + counts.stickers > 0;
  const firstDrawMs = first ? Math.round(performance.now() - startedAt!) : metrics.firstDrawMs;
  update({ ...counts, firstDrawMs });
  if (first) log(`first draw ms=${firstDrawMs}`);
  log(`drawn dots=${counts.dots} stickers=${counts.stickers} labels=${counts.labels}`);
}

/** The graph screen committed once more. */
export function rendered() {
  update({ renders: metrics.renders + 1 });
}

/** One frame interval from the UI thread. Every second of frames is summarized, shown and written to the file. */
export function frameSample(interval: number) {
  try {
    pending.push(interval);
    pendingMs += interval;
    if (pendingMs < 1000) return;
    const frame = summarize(pending);
    pending = [];
    pendingMs = 0;
    update({ frame, ...memory() });
    log(`frame ms p50=${frame.p50} p95=${frame.p95} max=${frame.max} n=${frame.count} heapMB=${metrics.heapMB} renders=${metrics.renders}`);
    persist();
  } catch (e) {
    failed(e);
  }
}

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
