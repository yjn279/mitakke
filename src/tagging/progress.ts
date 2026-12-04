/** How far the tagging is (pure). */
import type { TagStatus } from '../db/sql';

export type TagCount = { status: TagStatus; count: number };

export type TagProgress = { done: number; total: number };

/**
 * done = the items tagged; total = done + the items still waiting to be tagged. Skipped items (nothing to tag from) and failed
 * items (given up) are in neither, so they never keep the row showing. Null when nothing is waiting.
 */
export function tagProgress(counts: readonly TagCount[]): TagProgress | null {
  const of = (status: TagStatus) => counts.filter((c) => c.status === status).reduce((sum, c) => sum + c.count, 0);
  const waiting = of('pending');
  return waiting === 0 ? null : { done: of('done'), total: of('done') + waiting };
}
