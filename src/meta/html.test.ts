import { absoluteUrl, decodeEntities, parseMeta } from './html';

const page = 'https://example.com/a/b?x=1';

describe('parseMeta', () => {
  it('reads OGP title, description and image', () => {
    const html = `<head>
      <meta property="og:title" content="OG \u30bf\u30a4\u30c8\u30eb">
      <meta property="og:description" content="\u8aac\u660e\u6587">
      <meta property="og:image" content="https://example.com/og.png">
      <title>\u7121\u8996\u3055\u308c\u308b</title></head>`;
    expect(parseMeta(html, page)).toEqual({
      title: 'OG \u30bf\u30a4\u30c8\u30eb',
      description: '\u8aac\u660e\u6587',
      imageUrl: 'https://example.com/og.png',
      siteName: null,
    });
  });

  it('reads attributes in reverse order', () => {
    const html = '<meta content="\u9006\u9806" property="og:title"><meta content="https://example.com/i.jpg" property="og:image">';
    expect(parseMeta(html, page)).toMatchObject({ title: '\u9006\u9806', imageUrl: 'https://example.com/i.jpg' });
  });

  it('is not cut by the other quote inside content', () => {
    expect(parseMeta(`<meta property="og:title" content="Don't">`, page).title).toBe("Don't");
    expect(parseMeta(`<meta property='og:title' content='Say "hi"'>`, page).title).toBe('Say "hi"');
    expect(parseMeta(`<meta content="Don't" property="og:title">`, page).title).toBe("Don't");
  });

  it('is not cut by > inside content', () => {
    expect(parseMeta('<meta property="og:title" content="a > b">', page).title).toBe('a > b');
  });

  it('restores decimal and hexadecimal references', () => {
    const html = '<meta property="og:title" content="It&#39;s &#x27;ok&#x27; &amp; &#x1F600; &lt;3">';
    expect(parseMeta(html, page).title).toBe("It's 'ok' & \u{1F600} <3");
  });

  it('falls back from OGP to the Twitter card, then to <title>', () => {
    const twitter = '<meta name="twitter:title" content="TW"><meta name="twitter:image" content="/t.png"><title>T</title>';
    expect(parseMeta(twitter, page)).toMatchObject({ title: 'TW', imageUrl: 'https://example.com/t.png' });
    const plain = '<title>\n  Plain &amp; Title \n</title><meta name="description" content="D">';
    expect(parseMeta(plain, page)).toEqual({ title: 'Plain & Title', description: 'D', imageUrl: null, siteName: null });
  });

  it('HTML with nothing gives all null', () => {
    expect(parseMeta('<html><body>nothing</body></html>', page)).toEqual({
      title: null,
      description: null,
      imageUrl: null,
      siteName: null,
    });
    expect(parseMeta('', page).title).toBeNull();
  });

  it('an empty content counts as missing and moves on', () => {
    expect(parseMeta('<meta property="og:title" content=""><title>T</title>', page).title).toBe('T');
  });
});

describe('parseMeta site name', () => {
  it('reads og:site_name, in either attribute order and with character references', () => {
    expect(parseMeta('<meta property="og:site_name" content="Example Blog">', page).siteName).toBe('Example Blog');
    expect(parseMeta('<meta content="Example Blog" property="og:site_name">', page).siteName).toBe('Example Blog');
    expect(parseMeta('<meta property="og:site_name" content="  Q&amp;A &#x2F; Notes ">', page).siteName).toBe('Q&A / Notes');
  });

  it('whitespace only counts as none, and twitter:site is not used', () => {
    expect(parseMeta('<meta property="og:site_name" content="   ">', page).siteName).toBeNull();
    expect(parseMeta('<meta name="twitter:site" content="@example">', page).siteName).toBeNull();
  });
});

describe('decodeEntities', () => {
  it('unreadable or out-of-range references stay as they are', () => {
    expect(decodeEntities('&unknown; &#0; &#xD800; &#99999999;')).toBe('&unknown; &#0; &#xD800; &#99999999;');
  });
  it('decodes only once', () => {
    expect(decodeEntities('&amp;lt;')).toBe('&lt;');
  });
});

describe('absoluteUrl', () => {
  it('resolves absolute, protocol-relative, root-relative and directory-relative URLs', () => {
    expect(absoluteUrl('https://cdn.example.com/a.png', page)).toBe('https://cdn.example.com/a.png');
    expect(absoluteUrl('//cdn.example.com/a.png', page)).toBe('https://cdn.example.com/a.png');
    expect(absoluteUrl('/a.png', page)).toBe('https://example.com/a.png');
    expect(absoluteUrl('a.png', page)).toBe('https://example.com/a/a.png');
    expect(absoluteUrl('a.png', 'https://example.com')).toBe('https://example.com/a.png');
  });
  it('anything but http(s) is null', () => {
    expect(absoluteUrl('data:image/png;base64,AAAA', page)).toBeNull();
  });
});
