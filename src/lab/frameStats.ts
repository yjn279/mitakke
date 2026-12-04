/** Frame interval statistics, computed on the JS thread (never inside a worklet). */

export type FrameStats = { p50: number; p95: number; max: number; count: number };

const round = (value: number) => Math.round(value * 10) / 10;

/** Median, 95th percentile and longest of frame intervals (ms). Throws on an empty input: there is nothing to report. */
export function summarize(intervals: readonly number[]): FrameStats {
  if (intervals.length === 0) throw new Error('No frame intervals to summarize');
  const sorted = [...intervals].sort((a, b) => a - b);
  const at = (fraction: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))];
  return { p50: round(at(0.5)), p95: round(at(0.95)), max: round(sorted[sorted.length - 1]), count: sorted.length };
}
