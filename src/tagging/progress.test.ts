import { tagProgress } from './progress';

describe('tagProgress', () => {
  it('counts the tagged items over the tagged and the waiting ones', () => {
    expect(tagProgress([{ status: 'done', count: 12 }, { status: 'pending', count: 68 }])).toEqual({ done: 12, total: 80 });
  });

  it('starts at 0 when nothing is tagged yet', () => {
    expect(tagProgress([{ status: 'pending', count: 5 }])).toEqual({ done: 0, total: 5 });
  });

  it('leaves out skipped and failed items', () => {
    expect(
      tagProgress([{ status: 'done', count: 3 }, { status: 'pending', count: 1 }, { status: 'skipped', count: 9 }, { status: 'failed', count: 2 }]),
    ).toEqual({ done: 3, total: 4 });
  });

  it('is null when nothing is waiting, even with skipped or failed items', () => {
    expect(tagProgress([])).toBeNull();
    expect(tagProgress([{ status: 'done', count: 4 }, { status: 'skipped', count: 1 }, { status: 'failed', count: 1 }])).toBeNull();
  });
});
