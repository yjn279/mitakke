import { filterBySite, resolveSite, siteKey, siteOptions } from './siteFilter';

const item = (site: string, savedAt: number, domain = 'example.com') => ({
  site,
  platform: 'web' as const,
  domain,
  savedAt,
});

describe('siteOptions', () => {
  it('lists only the sites the items belong to, the one with the most items first, equal counts by name', () => {
    const items = [item('B', 1), item('A', 2), item('C', 3), item('C', 4), item('A', 5), item('D', 6), item('D', 7), item('D', 8)];
    expect(siteOptions(items).map(({ name, count }) => [name, count])).toEqual([
      ['D', 3],
      ['A', 2],
      ['C', 2],
      ['B', 1],
    ]);
  });

  it('merges spellings that differ in case or surrounding spaces, showing the newest spelling', () => {
    const options = siteOptions([item('Note', 1), item(' NOTE ', 3), item('note', 2)]);
    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({ key: 'note', name: 'NOTE', count: 3 });
    expect(options[0].newest.savedAt).toBe(3);
  });

  it('shows the spelling most items use, and the most recent one when the counts are equal', () => {
    const options = siteOptions([item('Note', 1), item('NOTE', 5), item('Note', 2), item('note', 3)]);
    expect(options[0]).toMatchObject({ key: 'note', name: 'Note', count: 4 });
    expect(siteOptions([item('Note', 1), item('NOTE', 2)])[0]!.name).toBe('NOTE');
  });

  it('merges names that differ only in the whitespace inside them', () => {
    const options = siteOptions([item('News Example', 1), item('News  Example', 2), item(' news example ', 3), item('News\tExample', 4)]);
    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({ key: 'news example', name: 'News Example', count: 4 });
    expect(options[0].newest.savedAt).toBe(4);
  });

  it('names an item that has no recorded site from its platform and domain', () => {
    const options = siteOptions([{ site: '', platform: 'youtube' as const, domain: 'youtube.com', savedAt: 1 }, item('', 2, 'www.example.com')]);
    expect(options.map(({ name }) => name).sort()).toEqual(['Example', 'YouTube']);
  });

  it('is empty without items and gives the same result for the same input', () => {
    expect(siteOptions([])).toEqual([]);
    const items = [item('A', 1), item('B', 2)];
    expect(siteOptions(items)).toEqual(siteOptions(items));
  });
});

describe('filterBySite', () => {
  const items = [item('A', 1), item('a ', 2), item('B', 3)];

  it('keeps everything when no site is chosen', () => {
    expect(filterBySite(items, null)).toBe(items);
  });

  it('keeps only the chosen site, whatever its spelling', () => {
    expect(filterBySite(items, 'a')).toEqual([items[0], items[1]]);
  });

  it('works together with a search: it filters what the search returned', () => {
    const found = items.filter((it) => it.savedAt !== 1);
    expect(filterBySite(found, 'a')).toEqual([items[1]]);
  });
});

describe('resolveSite', () => {
  const options = siteOptions([item('A', 1), item('B', 2)]);

  it('keeps a chosen site that is still there', () => {
    expect(resolveSite('a', options)).toBe('a');
  });

  it('goes back to all when the chosen site is gone, or nothing is chosen', () => {
    expect(resolveSite('c', options)).toBeNull();
    expect(resolveSite(null, options)).toBeNull();
    expect(resolveSite('a', [])).toBeNull();
  });
});

describe('siteKey, in the filter', () => {
  it('chooses every spelling of one site', () => {
    const items = [item('News Example', 1), item('NEWS  EXAMPLE', 2), item('Other', 3)];
    expect(filterBySite(items, 'news example')).toEqual([items[0], items[1]]);
  });
});

describe('siteKey', () => {
  it('ignores case and surrounding spaces', () => {
    expect(siteKey(item('  Note ', 1))).toBe('note');
  });
});
