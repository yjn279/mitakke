import { absoluteUrl, decodeEntities, parseMeta } from './html';

const page = 'https://example.com/a/b?x=1';

describe('parseMeta', () => {
  it('OGP の title・description・image を取る', () => {
    const html = `<head>
      <meta property="og:title" content="OG タイトル">
      <meta property="og:description" content="説明文">
      <meta property="og:image" content="https://example.com/og.png">
      <title>無視される</title></head>`;
    expect(parseMeta(html, page)).toEqual({
      title: 'OG タイトル',
      description: '説明文',
      imageUrl: 'https://example.com/og.png',
    });
  });

  it('属性の順序が逆でも取れる', () => {
    const html = '<meta content="逆順" property="og:title"><meta content="https://example.com/i.jpg" property="og:image">';
    expect(parseMeta(html, page)).toMatchObject({ title: '逆順', imageUrl: 'https://example.com/i.jpg' });
  });

  it('content の中の逆の引用符で切れない', () => {
    expect(parseMeta(`<meta property="og:title" content="Don't">`, page).title).toBe("Don't");
    expect(parseMeta(`<meta property='og:title' content='Say "hi"'>`, page).title).toBe('Say "hi"');
    expect(parseMeta(`<meta content="Don't" property="og:title">`, page).title).toBe("Don't");
  });

  it('content の中に > があっても切れない', () => {
    expect(parseMeta('<meta property="og:title" content="a > b">', page).title).toBe('a > b');
  });

  it('10進と16進の文字参照を戻す', () => {
    const html = '<meta property="og:title" content="It&#39;s &#x27;ok&#x27; &amp; &#x1F600; &lt;3">';
    expect(parseMeta(html, page).title).toBe("It's 'ok' & \u{1F600} <3");
  });

  it('OGP が無ければ Twitter カード、それも無ければ <title>', () => {
    const twitter = '<meta name="twitter:title" content="TW"><meta name="twitter:image" content="/t.png"><title>T</title>';
    expect(parseMeta(twitter, page)).toMatchObject({ title: 'TW', imageUrl: 'https://example.com/t.png' });
    const plain = '<title>\n  Plain &amp; Title \n</title><meta name="description" content="D">';
    expect(parseMeta(plain, page)).toEqual({ title: 'Plain & Title', description: 'D', imageUrl: null });
  });

  it('何も無い HTML は全部 null', () => {
    expect(parseMeta('<html><body>nothing</body></html>', page)).toEqual({
      title: null,
      description: null,
      imageUrl: null,
    });
    expect(parseMeta('', page).title).toBeNull();
  });

  it('空の content は無いものとして次に進む', () => {
    expect(parseMeta('<meta property="og:title" content=""><title>T</title>', page).title).toBe('T');
  });
});

describe('decodeEntities', () => {
  it('解釈できない参照や範囲外はそのまま', () => {
    expect(decodeEntities('&unknown; &#0; &#xD800; &#99999999;')).toBe('&unknown; &#0; &#xD800; &#99999999;');
  });
  it('一度だけ戻す', () => {
    expect(decodeEntities('&amp;lt;')).toBe('&lt;');
  });
});

describe('absoluteUrl', () => {
  it('絶対・プロトコル相対・ルート相対・ディレクトリ相対を http(s) の絶対 URL にする', () => {
    expect(absoluteUrl('https://cdn.example.com/a.png', page)).toBe('https://cdn.example.com/a.png');
    expect(absoluteUrl('//cdn.example.com/a.png', page)).toBe('https://cdn.example.com/a.png');
    expect(absoluteUrl('/a.png', page)).toBe('https://example.com/a.png');
    expect(absoluteUrl('a.png', page)).toBe('https://example.com/a/a.png');
    expect(absoluteUrl('a.png', 'https://example.com')).toBe('https://example.com/a.png');
  });
  it('http(s) 以外は null', () => {
    expect(absoluteUrl('data:image/png;base64,AAAA', page)).toBeNull();
  });
});
