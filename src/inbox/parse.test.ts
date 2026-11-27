import { isInboxFileName, oldestFirst, parseInboxEntry } from './parse';

const valid = {
  id: '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
  url: 'https://example.com/a?b=1',
  text: 'read later',
  savedAt: '2026-11-28T09:15:00.000Z',
};

const parse = (value: unknown) => parseInboxEntry(JSON.stringify(value));

describe('parseInboxEntry', () => {
  it('reads valid content', () => {
    expect(parse(valid)).toEqual({
      ok: true,
      entry: { ...valid, savedAt: Date.UTC(2026, 10, 28, 9, 15, 0) },
    });
  });

  it('reads a null text', () => {
    expect(parse({ ...valid, text: null })).toMatchObject({ ok: true, entry: { text: null } });
  });

  it('ignores extra fields', () => {
    expect(parse({ ...valid, extra: 1 }).ok).toBe(true);
  });

  it('reads a date without fractional seconds', () => {
    expect(parse({ ...valid, savedAt: '2026-11-28T09:15:00Z' }).ok).toBe(true);
  });

  it.each([
    ['id', 'idInvalid'],
    ['url', 'urlMissing'],
    ['text', 'textInvalid'],
    ['savedAt', 'savedAtFormat'],
  ])('a missing %s is an error', (key, error) => {
    const { [key as keyof typeof valid]: _omitted, ...rest } = valid;
    expect(parse(rest)).toMatchObject({ ok: false, error });
  });

  it.each([
    ['ftp', 'ftp://example.com/a', 'urlNotHttp'],
    ['file', 'file:///etc/hosts', 'urlNotHttp'],
    ['javascript', 'javascript:alert(1)', 'urlNotHttp'],
    ['no scheme', 'example.com', 'urlUnreadable'],
    ['no host', 'https://', 'urlUnreadable'],
    ['empty', '', 'urlUnreadable'],
  ])('a %s url is an error', (_label, url, error) => {
    expect(parse({ ...valid, url })).toMatchObject({ ok: false, error });
  });

  it.each([
    ['a non-date string', 'yesterday', 'savedAtFormat'],
    ['a nonexistent day', '2026-13-45T00:00:00Z', 'savedAtUnreadable'],
    ['no time zone', '2026-11-28T09:15:00', 'savedAtFormat'],
    ['a number', 1795857300000, 'savedAtFormat'],
  ])('%s as savedAt is an error', (_label, savedAt, error) => {
    expect(parse({ ...valid, savedAt })).toMatchObject({ ok: false, error });
  });

  it.each([
    ['an uppercase UUID', '0A1B2C3D-4E5F-4A6B-8C7D-9E0F1A2B3C4D'],
    ['a non-UUID', 'abc'],
    ['a number', 1],
  ])('%s as id is an error', (_label, id) => {
    expect(parse({ ...valid, id })).toMatchObject({ ok: false, error: 'idInvalid' });
  });

  it('a text that is neither a string nor null is an error', () => {
    expect(parse({ ...valid, text: 1 })).toMatchObject({ ok: false, error: 'textInvalid' });
  });

  it('broken JSON is an error with the parser detail', () => {
    const result = parseInboxEntry('{"id":');
    expect(result).toMatchObject({ ok: false, error: 'jsonSyntax' });
    expect(result.ok === false && result.detail).toBeTruthy();
  });

  it.each(['[]', 'null', '"x"', '1'])('non-object JSON (%s) is an error', (source) => {
    expect(parseInboxEntry(source)).toMatchObject({ ok: false, error: 'notObject' });
  });
});

describe('isInboxFileName', () => {
  it('only <UUID>.json is a target', () => {
    expect(isInboxFileName(`${valid.id}.json`)).toBe(true);
  });

  it.each([
    `.${valid.id}.tmp`,
    `${valid.id}.json.tmp`,
    `.${valid.id}.json`,
    `${valid.id}`,
    'abc.json',
    '.DS_Store',
  ])('%s is not a target', (name) => {
    expect(isInboxFileName(name)).toBe(false);
  });
});

describe('oldestFirst', () => {
  it('orders by savedAt, oldest first, without changing the input', () => {
    const at = (savedAt: number) => ({ entry: { id: String(savedAt), url: 'https://example.com', text: null, savedAt } });
    const input = [at(3000), at(1000), at(2000)];
    expect(oldestFirst(input).map((i) => i.entry.savedAt)).toEqual([1000, 2000, 3000]);
    expect(input.map((i) => i.entry.savedAt)).toEqual([3000, 1000, 2000]);
  });
});
