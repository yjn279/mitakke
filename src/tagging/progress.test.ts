import { tagProgress, tagRow } from './progress';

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
