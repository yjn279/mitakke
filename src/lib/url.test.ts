import { domainOf, normalizeUrl, platformOf, urlFromInput } from './url';

describe('urlFromInput', () => {
  it.each(['https://example.com', 'http://example.com/a?b=1', '  https://example.com  ', 'HTTPS://Example.com'])(
    '%j は URL',
    (input) => expect(urlFromInput(input)).toBe(input.trim()),
  );

  it.each(['cat', 'example.com', 'https://', 'ftp://example.com', '見た https://example.com', '', '  ', 'https://a.com b', 'https:///path'])(
    '%j は URL ではない',
    (input) => expect(urlFromInput(input)).toBeNull(),
  );
});

describe('normalizeUrl', () => {
  it('1. スキームとホストを揃え、http は https にする', () => {
    expect(normalizeUrl('http://Example.COM/Path')).toBe('https://example.com/Path');
  });

  it('2. www. を外す。YouTube / X / TikTok / Instagram は m. と mobile. も外し、twitter.com は x.com にする', () => {
    expect(normalizeUrl('https://www.example.com/a')).toBe('https://example.com/a');
    expect(normalizeUrl('https://m.example.com/a')).toBe('https://m.example.com/a');
    expect(normalizeUrl('https://m.tiktok.com/@a/video/1')).toBe('https://tiktok.com/@a/video/1');
    expect(normalizeUrl('https://mobile.twitter.com/a/status/1')).toBe('https://x.com/a/status/1');
    expect(normalizeUrl('https://m.instagram.com/p/abc')).toBe('https://instagram.com/p/abc');
    expect(normalizeUrl('https://twitter.com/a/status/1?s=46&t=x')).toBe(normalizeUrl('https://x.com/a/status/1'));
  });

  it('3. # 以降を外す', () => {
    expect(normalizeUrl('https://example.com/a#top')).toBe('https://example.com/a');
  });

  it('4. YouTube の動画は同じ値になる', () => {
    const expected = 'https://youtube.com/watch?v=abc';
    expect(normalizeUrl('https://youtu.be/abc?si=x')).toBe(expected);
    expect(normalizeUrl('https://www.youtube.com/watch?v=abc&feature=shared')).toBe(expected);
    expect(normalizeUrl('https://m.youtube.com/shorts/abc')).toBe(expected);
    expect(normalizeUrl('https://youtube.com/live/abc?si=y')).toBe(expected);
    expect(normalizeUrl('https://www.youtube.com/watch?list=PL1&v=abc')).toBe(expected);
  });

  it('4. 動画でない YouTube は si と feature だけを外し、list は残す', () => {
    expect(normalizeUrl('https://www.youtube.com/playlist?list=PL1&si=x')).toBe('https://youtube.com/playlist?list=PL1');
    expect(normalizeUrl('https://www.youtube.com/playlist?list=PL2')).not.toBe(
      normalizeUrl('https://www.youtube.com/playlist?list=PL1'),
    );
    expect(normalizeUrl('https://www.youtube.com/@channel?feature=x')).toBe('https://youtube.com/@channel');
  });

  it('5. X / TikTok / Instagram はクエリをすべて外す', () => {
    expect(normalizeUrl('https://x.com/a/status/1?s=46&t=x')).toBe('https://x.com/a/status/1');
    expect(normalizeUrl('https://www.tiktok.com/@a/video/1?lang=ja')).toBe('https://tiktok.com/@a/video/1');
    expect(normalizeUrl('https://www.instagram.com/p/abc/?igsh=x')).toBe('https://instagram.com/p/abc');
  });

  it('6. 追跡用のクエリを外し、残りを名前順に並べる', () => {
    expect(normalizeUrl('https://example.com/a/?utm_source=x&b=2&a=1#top')).toBe('https://example.com/a?a=1&b=2');
    expect(normalizeUrl('https://example.com/?fbclid=1&gclid=2&igsh=3&igshid=4&UTM_medium=x')).toBe('https://example.com/');
  });

  it('7. パス末尾の / を外す（ルートは残す）', () => {
    expect(normalizeUrl('https://example.com')).toBe('https://example.com/');
    expect(normalizeUrl('https://example.com/')).toBe('https://example.com/');
    expect(normalizeUrl('https://example.com/a/b/')).toBe('https://example.com/a/b');
  });

  it('URL として読めなければ例外', () => {
    expect(() => normalizeUrl('cat')).toThrow();
  });
});

describe('platformOf / domainOf', () => {
  it.each([
    ['youtube.com', 'youtube'],
    ['www.youtube.com', 'youtube'],
    ['m.youtube.com', 'youtube'],
    ['youtu.be', 'youtube'],
    ['x.com', 'x'],
    ['mobile.twitter.com', 'x'],
    ['twitter.com', 'x'],
    ['www.tiktok.com', 'tiktok'],
    ['vm.tiktok.com', 'tiktok'],
    ['www.instagram.com', 'instagram'],
    ['example.com', 'web'],
    ['notyoutube.com', 'web'],
    ['fakex.com', 'web'],
  ])('%s は %s', (host, platform) => expect(platformOf(host)).toBe(platform));

  it('ドメインは www. を外したホスト名', () => {
    expect(domainOf('www.Example.com')).toBe('example.com');
    expect(domainOf('m.youtube.com')).toBe('m.youtube.com');
  });
});
