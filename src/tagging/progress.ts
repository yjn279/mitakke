/** How far the tagging is (pure). */
import type { TagStatus } from '../db/sql';

export type TagCount = { status: TagStatus; count: number };

/** done = tagged items; total = done + items waiting; failed = items given up. */
export type TagProgress = { done: number; total: number; failed: number };

/**
 * Skipped items (nothing to tag from) are in no count. Null when nothing is waiting and nothing failed,
 * so a waiting or failed item never disappears from the row.
 */
export function tagProgress(counts: readonly TagCount[]): TagProgress | null {
  const of = (status: TagStatus) => counts.filter((c) => c.status === status).reduce((sum, c) => sum + c.count, 0);
  const waiting = of('pending');
  const failed = of('failed');
  return waiting === 0 && failed === 0 ? null : { done: of('done'), total: of('done') + waiting, failed };
}

/**
 * What the row says. running: the queue is tagging (done / total). waiting: a pass ended with items still waiting
 * (for example their page could not be fetched), or an item has stalled in the run that is still going. failed: items were given up, nothing waits.
 */
export type TagRow =
  | { kind: 'running'; done: number; total: number }
  | { kind: 'waiting'; waiting: number; failed: number }
  | { kind: 'failed'; failed: number };

export function tagRow(progress: TagProgress | null, running: boolean, stalled = false): TagRow | null {
  if (progress === null) return null;
  const waiting = progress.total - progress.done;
  if (waiting > 0) return running && !stalled ? { kind: 'running', done: progress.done, total: progress.total } : { kind: 'waiting', waiting, failed: progress.failed };
  return progress.failed > 0 ? { kind: 'failed', failed: progress.failed } : null;
}

/**
 * What the map screen says while no item of the chosen site is tagged. It says "organizing" only while the queue is
 * running; otherwise nothing waits and nothing failed, so every item was skipped (nothing to tag from).
 */
export type EmptyRow = TagRow | { kind: 'organizing' } | { kind: 'skipped' };

export function emptyRow(progress: TagProgress | null, running: boolean, stalled = false): EmptyRow {
  return tagRow(progress, running, stalled) ?? (running && !stalled ? { kind: 'organizing' } : { kind: 'skipped' });
}
