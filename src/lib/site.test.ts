import { SITE_NAME_MAX_LENGTH, siteLabel, siteName } from './site';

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
