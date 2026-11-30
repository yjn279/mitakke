import { SITE_NAME_MAX_LENGTH, commonSiteName, siteKeyOf, siteLabel, siteName } from './site';

describe('siteName', () => {
  it('known platforms have fixed names, whatever og:site_name says', () => {
    expect(siteName('https://www.youtube.com/watch?v=a', 'Other')).toBe('YouTube');
    expect(siteName('https://youtu.be/a', null)).toBe('YouTube');
    expect(siteName('https://twitter.com/jack/status/1', null)).toBe('X');
    expect(siteName('https://www.tiktok.com/@a/video/1', null)).toBe('TikTok');
    expect(siteName('https://www.instagram.com/p/a/', null)).toBe('Instagram');
  });

  it('a web page uses og:site_name first', () => {
    expect(siteName('https://example.com/a', 'My Blog')).toBe('My Blog');
  });

  it('without og:site_name it is made from the domain', () => {
    expect(siteName('https://www.example.com/a', null)).toBe('Example');
    expect(siteName('https://blog.example.co.jp/a', null)).toBe('Example');
    expect(siteName('https://a.b.news.example.org/a', null)).toBe('Example');
    expect(siteName('https://my-site99.dev/a', '')).toBe('My-site99');
    expect(siteName('https://xn--eckwa2aa3a9c8j8bi.jp/a', null)).toBe('Xn--eckwa2aa3a9c8j8bi');
    expect(siteName('https://localhost:8080/a', null)).toBe('Localhost');
    expect(siteName('http://192.168.0.1/a', null)).toBe('192.168.0.1');
  });

  it('is cut at the limit', () => {
    const long = 'a'.repeat(SITE_NAME_MAX_LENGTH + 10);
    expect(siteName('https://example.com', long)).toHaveLength(SITE_NAME_MAX_LENGTH);
    expect([...siteName('https://example.com', '\u{1F600}'.repeat(30))]).toHaveLength(SITE_NAME_MAX_LENGTH);
    expect(siteName(`https://${'b'.repeat(40)}.com`, null)).toHaveLength(SITE_NAME_MAX_LENGTH);
  });

  it('gives the same result for the same input', () => {
    expect(siteName('https://blog.example.com/a', 'X Y')).toBe(siteName('https://blog.example.com/a', 'X Y'));
  });
});

describe('siteLabel', () => {
  it('uses the recorded site when there is one', () => {
    expect(siteLabel({ site: 'My Blog', platform: 'web', domain: 'example.com' })).toBe('My Blog');
  });

  it('with no site, decides from the platform and domain', () => {
    expect(siteLabel({ site: '', platform: 'youtube', domain: 'youtube.com' })).toBe('YouTube');
    expect(siteLabel({ site: '', platform: 'web', domain: 'example.com' })).toBe('Example');
    expect(siteLabel({ site: '', platform: 'web', domain: 'blog.example.co.jp' })).toBe('Example');
  });
});

describe('siteKeyOf', () => {
  it('ignores case, surrounding spaces and the amount of inner whitespace', () => {
    expect(siteKeyOf(' News  Example\t')).toBe('news example');
    expect(siteKeyOf('news\u00a0\nexample')).toBe('news example');
    expect(siteKeyOf('NEWS EXAMPLE')).toBe(siteKeyOf('news example'));
  });

  it('keeps names that differ in more than case and whitespace apart', () => {
    expect(siteKeyOf('NewsExample')).not.toBe(siteKeyOf('News Example'));
  });
});

describe('commonSiteName', () => {
  const web = (site: string, savedAt: number) => ({ site, platform: 'web' as const, domain: 'example.com', savedAt });

  it('is the spelling most of the items use', () => {
    expect(commonSiteName([web('NASA', 3), web('Nasa', 1), web('Nasa', 2)])).toBe('Nasa');
  });

  it('breaks a tie by the most recent item', () => {
    expect(commonSiteName([web('NASA', 3), web('Nasa', 1), web('nasa', 2)])).toBe('NASA');
    expect(commonSiteName([web('Nasa', 1), web('NASA', 2), web('Nasa', 5), web('NASA', 4)])).toBe('Nasa');
  });

  it('counts spellings that differ only in whitespace as one, and shows them tidied', () => {
    expect(commonSiteName([web(' News  Example ', 1), web('News Example', 2), web('news example', 3), web('NEWS EXAMPLE', 4)])).toBe('News Example');
  });

  it('does not depend on the order of the items', () => {
    const items = [web('A b', 1), web('a B', 1), web('A b', 0), web('a B', 0)];
    expect(commonSiteName(items)).toBe(commonSiteName([...items].reverse()));
  });

  it('names an item with no recorded site from its domain', () => {
    expect(commonSiteName([web('', 1), web('', 2)])).toBe('Example');
  });

  it('fails without items', () => {
    expect(() => commonSiteName([])).toThrow();
  });
});
