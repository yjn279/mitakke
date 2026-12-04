/** The time slider's dates (pure). The slider moves in whole days, from the day of the oldest tagged item to today. */
import type { TaggedItem } from './circles';

export type SliderRange = {
  /** Local midnight of the first day, Unix milliseconds */
  first: number;
  /** Days from the first day to the last; the slider can move only when this is at least 1 */
  days: number;
};

const dayStart = (time: number): Date => {
  const date = new Date(time);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
};

/** Whole local days from one midnight to another (a day with a clock change still counts once) */
const daysBetween = (from: Date, to: Date): number =>
  Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 86_400_000);

/** The slider's span: from the oldest tagged item's day to the day of `now` (or of the newest item, if that is later). Null with no tagged item. */
export function sliderRange(items: readonly TaggedItem[], now: number): SliderRange | null {
  let oldest = Infinity;
  let newest = -Infinity;
  for (const item of items) {
    if (item.topic === '') continue;
    if (item.savedAt < oldest) oldest = item.savedAt;
    if (item.savedAt > newest) newest = item.savedAt;
  }
  if (oldest === Infinity) return null;
  const first = dayStart(oldest);
  return { first: first.getTime(), days: daysBetween(first, dayStart(Math.max(now, newest))) };
}

/** Whether there is more than one day to choose from */
export const canSlide = (range: SliderRange | null): range is SliderRange => range !== null && range.days >= 1;

/** The nearest day (0 at the left end) for a position from 0 to 1 along the track. A worklet: the slider's gesture calls it on the UI thread. */
export function dayOfFraction(range: SliderRange, fraction: number): number {
  'worklet';
  return Math.min(range.days, Math.max(0, Math.round(fraction * range.days)));
}

/** Local midnight of a day of the slider, for showing its date */
export function dateOfDay(range: SliderRange, day: number): number {
  const first = new Date(range.first);
  return new Date(first.getFullYear(), first.getMonth(), first.getDate() + day).getTime();
}

/**
 * The `asOf` for circlesAsOf: the end of that day, so the left end holds the items of the first day only.
 * The right end is Infinity: every item.
 */
export function asOfOfDay(range: SliderRange, day: number): number {
  if (day >= range.days) return Infinity;
  const date = new Date(dateOfDay(range, Math.max(0, day)));
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime() - 1;
}
