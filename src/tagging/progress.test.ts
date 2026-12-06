import { emptyRow, tagProgress, tagRow, type TagCount } from './progress';
import type { TagStatus } from '../db/sql';

describe('tagProgress', () => {
  it('counts the tagged items over the tagged and the waiting ones', () => {
    expect(tagProgress([{ status: 'done', count: 12 }, { status: 'pending', count: 68 }])).toEqual({ done: 12, total: 80, failed: 0 });
  });

  it('starts at 0 when nothing is tagged yet', () => {
    expect(tagProgress([{ status: 'pending', count: 5 }])).toEqual({ done: 0, total: 5, failed: 0 });
  });

  it('leaves out skipped items and counts failed ones apart', () => {
    expect(
      tagProgress([{ status: 'done', count: 3 }, { status: 'pending', count: 1 }, { status: 'skipped', count: 9 }, { status: 'failed', count: 2 }]),
    ).toEqual({ done: 3, total: 4, failed: 2 });
  });

  it('is null when nothing is waiting or failed, even with skipped items', () => {
    expect(tagProgress([])).toBeNull();
    expect(tagProgress([{ status: 'done', count: 4 }, { status: 'skipped', count: 1 }])).toBeNull();
  });

  it('keeps failed items when nothing else waits', () => {
    expect(tagProgress([{ status: 'done', count: 4 }, { status: 'failed', count: 1 }])).toEqual({ done: 4, total: 4, failed: 1 });
  });
});

describe('tagRow', () => {
  it('shows the count while the queue runs', () => {
    expect(tagRow({ done: 0, total: 7, failed: 0 }, true)).toEqual({ kind: 'running', done: 0, total: 7 });
  });

  it('shows the waiting items when a pass ended with items left', () => {
    expect(tagRow({ done: 0, total: 7, failed: 0 }, false)).toEqual({ kind: 'waiting', waiting: 7, failed: 0 });
    expect(tagRow({ done: 2, total: 7, failed: 1 }, false)).toEqual({ kind: 'waiting', waiting: 5, failed: 1 });
  });

  it('shows the waiting items at once when an item stalled in the run that is still going', () => {
    expect(tagRow({ done: 1, total: 7, failed: 0 }, true, true)).toEqual({ kind: 'waiting', waiting: 6, failed: 0 });
  });

  it('shows the failed items when nothing waits, running or not', () => {
    expect(tagRow({ done: 4, total: 4, failed: 2 }, false)).toEqual({ kind: 'failed', failed: 2 });
    expect(tagRow({ done: 4, total: 4, failed: 2 }, true)).toEqual({ kind: 'failed', failed: 2 });
  });

  it('is null when there is nothing to say', () => {
    expect(tagRow(null, true)).toBeNull();
    expect(tagRow(null, false)).toBeNull();
  });
});

describe('emptyRow (no item of the chosen site is tagged)', () => {
  it('says organizing only while the queue runs', () => {
    expect(emptyRow(null, true)).toEqual({ kind: 'organizing' });
    expect(emptyRow(null, false)).toEqual({ kind: 'skipped' });
  });

  it('says skipped when everything was skipped and the queue is idle', () => {
    expect(emptyRow(tagProgress([{ status: 'skipped', count: 7 }]), false)).toEqual({ kind: 'skipped' });
  });

  it('says failed when everything failed, also when the queue is idle', () => {
    expect(emptyRow(tagProgress([{ status: 'failed', count: 7 }]), false)).toEqual({ kind: 'failed', failed: 7 });
  });

  it('never says organizing unless the queue runs without a stall, over every count combination', () => {
    const statuses: TagStatus[] = ['done', 'pending', 'failed', 'skipped'];
    for (const counts of [0, 1, 2].flatMap((a) => [0, 1].flatMap((b) => [0, 1].flatMap((c) => [0, 1].map((d) => [a, b, c, d]))))) {
      const list: TagCount[] = statuses.map((status, i) => ({ status, count: counts[i] }));
      for (const running of [false, true]) {
        for (const stalled of [false, true]) {
          const progress = tagProgress(list);
          const row = emptyRow(progress, running, stalled);
          const claimsWork = row.kind === 'running' || row.kind === 'organizing';
          if (claimsWork) expect(running && !stalled).toBe(true);
          if (row.kind === 'running') expect(counts[1]).toBeGreaterThan(0);
          if (row.kind === 'failed') expect(counts[2]).toBeGreaterThan(0);
          if (counts[1] > 0 && !claimsWork) expect(row.kind).toBe('waiting');
          if (counts[1] === 0 && counts[2] > 0) expect(row.kind).toBe('failed');
        }
      }
    }
  });
});
