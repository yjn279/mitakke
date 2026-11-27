import { isInboxFileName, parseInboxEntry } from './parse';

const valid = {
  id: '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
  url: 'https://example.com/a?b=1',
  text: 'あとで見る',
  savedAt: '2026-11-28T09:15:00.000Z',
};

const parse = (value: unknown) => parseInboxEntry(JSON.stringify(value));

describe('parseInboxEntry', () => {
  it('正しい中身を読む', () => {
    expect(parse(valid)).toEqual({
      ok: true,
      entry: { ...valid, savedAt: Date.UTC(2026, 10, 28, 9, 15, 0) },
    });
  });

  it('text が null でも読める', () => {
    const result = parse({ ...valid, text: null });
    expect(result).toMatchObject({ ok: true, entry: { text: null } });
  });

  it('余分な項目は無視する', () => {
    expect(parse({ ...valid, extra: 1 }).ok).toBe(true);
  });

  it('秒の小数が無い日時も読める', () => {
    expect(parse({ ...valid, savedAt: '2026-11-28T09:15:00Z' }).ok).toBe(true);
  });

  it.each(['id', 'url', 'text', 'savedAt'])('%s が無ければエラー', (key) => {
    const { [key as keyof typeof valid]: _omitted, ...rest } = valid;
    expect(parse(rest).ok).toBe(false);
  });

  it.each([
    ['ftp', 'ftp://example.com/a'],
    ['file', 'file:///etc/hosts'],
    ['javascript', 'javascript:alert(1)'],
    ['スキームなし', 'example.com'],
    ['ホストなし', 'https://'],
    ['空', ''],
  ])('url が %s ならエラー', (_label, url) => {
    expect(parse({ ...valid, url }).ok).toBe(false);
  });

  it.each([
    ['日時でない文字列', 'yesterday'],
    ['存在しない日', '2026-13-45T00:00:00Z'],
    ['タイムゾーンなし', '2026-11-28T09:15:00'],
    ['数値', 1795857300000],
  ])('savedAt が %s ならエラー', (_label, savedAt) => {
    expect(parse({ ...valid, savedAt }).ok).toBe(false);
  });

  it.each([
    ['大文字の UUID', '0A1B2C3D-4E5F-4A6B-8C7D-9E0F1A2B3C4D'],
    ['UUID でない', 'abc'],
    ['数値', 1],
  ])('id が %s ならエラー', (_label, id) => {
    expect(parse({ ...valid, id }).ok).toBe(false);
  });

  it('text が文字列でも null でもなければエラー', () => {
    expect(parse({ ...valid, text: 1 }).ok).toBe(false);
  });

  it('壊れた JSON はエラー', () => {
    expect(parseInboxEntry('{"id":')).toMatchObject({ ok: false });
  });

  it.each(['[]', 'null', '"x"', '1'])('オブジェクトでない JSON（%s）はエラー', (source) => {
    expect(parseInboxEntry(source).ok).toBe(false);
  });
});

describe('isInboxFileName', () => {
  it('<UUID>.json だけが対象', () => {
    expect(isInboxFileName(`${valid.id}.json`)).toBe(true);
  });

  it.each([
    `.${valid.id}.tmp`,
    `${valid.id}.json.tmp`,
    `.${valid.id}.json`,
    `${valid.id}`,
    'abc.json',
    '.DS_Store',
  ])('%s は対象外', (name) => {
    expect(isInboxFileName(name)).toBe(false);
  });
});
