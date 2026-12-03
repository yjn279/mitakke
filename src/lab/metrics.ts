/** Measurements of the internal (lab) build, kept in memory and written to the log with the prefix `[graph-lab]`. */

export type Metrics = {
  /** Item nodes of the layout that is running or done */
  items: number | null;
  layoutMs: number | null;
  /** From the start of the layout to the first screen that draws something */
  firstDrawMs: number | null;
  dots: number | null;
  stickers: number | null;
  labels: number | null;
  heapMB: number | null;
  frame: { p50: number; p95: number; max: number; count: number } | null;
};

let metrics: Metrics = { items: null, layoutMs: null, firstDrawMs: null, dots: null, stickers: null, labels: null, heapMB: null, frame: null };
let startedAt: number | null = null;
const listeners = new Set<() => void>();
const dataListeners = new Set<() => void>();

function update(patch: Partial<Metrics>) {
  metrics = { ...metrics, ...patch };
  listeners.forEach((listener) => listener());
}

function log(message: string) {
  console.log(`[graph-lab] ${message}`);
}

/** The JS heap in use, in MB. Throws when the engine does not report it. */
function heapMB(): number {
  const stats = (globalThis as { HermesInternal?: { getInstrumentedStats?: () => Record<string, number> } }).HermesInternal?.getInstrumentedStats?.();
  if (!stats || typeof stats.js_heapSize !== 'number') throw new Error('The JS engine does not report its heap size');
  return Math.round((stats.js_heapSize / 1024 / 1024) * 10) / 10;
}

export function layoutStarted(items: number) {
  startedAt = performance.now();
  update({ items, layoutMs: null, firstDrawMs: null, dots: null, stickers: null, labels: null });
  log(`layout start items=${items}`);
}

export function layoutFinished() {
  if (startedAt === null) throw new Error('layoutFinished without layoutStarted');
  const layoutMs = Math.round(performance.now() - startedAt);
  update({ layoutMs, heapMB: heapMB() });
  log(`layout done ms=${layoutMs}`);
}

/** What the screen draws now. The first call with something drawn after a layout start gives the first-draw time. */
export function drawn(counts: { dots: number; stickers: number; labels: number }) {
  const first = startedAt !== null && metrics.firstDrawMs === null && counts.dots + counts.stickers > 0;
  const firstDrawMs = first ? Math.round(performance.now() - startedAt!) : metrics.firstDrawMs;
  update({ ...counts, firstDrawMs });
  if (first) log(`first draw ms=${firstDrawMs}`);
  log(`drawn dots=${counts.dots} stickers=${counts.stickers} labels=${counts.labels}`);
}

export function frames(p50: number, p95: number, max: number, count: number) {
  const round = (value: number) => Math.round(value * 10) / 10;
  update({ frame: { p50: round(p50), p95: round(p95), max: round(max), count }, heapMB: heapMB() });
  log(`frame ms p50=${round(p50)} p95=${round(p95)} max=${round(max)} n=${count} heapMB=${metrics.heapMB}`);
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
