import { failedMeta, resolveMeta, type FetchedPage, type MetaIo } from './resolve';

const ytJson = JSON.stringify({
  title: 'Me at the zoo',
  author_name: 'jawed',
  thumbnail_url: 'https://i.ytimg.com/vi/x/hqdefault.jpg',
});
const xJson = JSON.stringify({ html: '<blockquote><p>just setting up my twttr</p></blockquote>' });
const xPage = '<meta property="og:image" content="https://pbs.twimg.com/a.jpg">';
const webPage = '<meta property="og:title" content="\u8a18\u61b6 - Wikipedia"><meta property="og:image" content="/img.png">';

type Route = FetchedPage | Error;

function io(routes: Record<string, Route>, saved: string[] = [], thumbnailError?: Error): MetaIo {
  return {
    async get(url) {
      const route = routes[url];
      if (!route) throw new Error(`unexpected request: ${url}`);
      if (route instanceof Error) throw route;
      return route;
    },
    async saveThumbnail(imageUrl) {
      if (thumbnailError) throw thumbnailError;
      saved.push(imageUrl);
      return 'thumb.jpg';
    },
  };
}

const ok = (text: string, url = ''): FetchedPage => ({ status: 200, text, url });

const YT = 'https://www.youtube.com/watch?v=jNQXAC9IVRw';
const YT_OEMBED = `https://www.youtube.com/oembed?url=${encodeURIComponent(YT)}&format=json`;
const X = 'https://x.com/jack/status/20';
const X_OEMBED = `https://publish.x.com/oembed?url=${encodeURIComponent(X)}`;

describe('resolveMeta', () => {
  it('success is ok with values and thumbnail', async () => {
    const saved: string[] = [];
    const result = await resolveMeta(YT, io({ [YT_OEMBED]: ok(ytJson) }, saved));
    expect(result).toEqual({
      title: 'Me at the zoo',
      author: 'jawed',
      description: null,
      thumbnail: 'thumb.jpg',
      status: 'ok',
      error: null,
    });
    expect(saved).toEqual(['https://i.ytimg.com/vi/x/hqdefault.jpg']);
  });

  it('a request failure is failed; the author from the URL stays', async () => {
    const result = await resolveMeta(X, io({ [X_OEMBED]: new Error('Network request failed') }));
    expect(result).toMatchObject({ status: 'failed', title: null, author: '@jack', error: 'Network request failed' });
  });

  it('an HTTP error is failed', async () => {
    const result = await resolveMeta(YT, io({ [YT_OEMBED]: { status: 404, text: 'nope', url: '' } }));
    expect(result.status).toBe('failed');
    expect(result.error).toContain('HTTP 404');
  });

  it('a missing title from the main source is failed (YouTube, TikTok, Web)', async () => {
    expect((await resolveMeta(YT, io({ [YT_OEMBED]: ok('{}') }))).status).toBe('failed');
    const tiktok = 'https://www.tiktok.com/@scout2015/video/1';
    const tt = await resolveMeta(tiktok, io({ [tiktok]: ok('<html></html>', tiktok) }));
    expect(tt).toMatchObject({ status: 'failed', author: '@scout2015' });
    const web = 'https://example.com/';
    expect((await resolveMeta(web, io({ [web]: ok('<html></html>', web) }))).status).toBe('failed');
  });

  it('broken JSON is failed', async () => {
    expect((await resolveMeta(YT, io({ [YT_OEMBED]: ok('{oops') }))).status).toBe('failed');
  });

  it('a thumbnail save failure is failed; values so far stay', async () => {
    const result = await resolveMeta(YT, io({ [YT_OEMBED]: ok(ytJson) }, [], new Error('disk full')));
    expect(result).toMatchObject({ status: 'failed', title: 'Me at the zoo', author: 'jawed', thumbnail: null, error: 'disk full' });
  });

  it('a missing image alone is ok', async () => {
    const web = 'https://example.com/';
    const result = await resolveMeta(web, io({ [web]: ok('<title>Plain</title>', web) }));
    expect(result).toMatchObject({ status: 'ok', title: 'Plain', thumbnail: null });
  });

  it('Web resolves a relative image URL against the final URL and encodes non-ASCII URLs', async () => {
    const saved: string[] = [];
    const wiki = 'https://ja.wikipedia.org/wiki/\u8a18\u61b6';
    const encoded = 'https://ja.wikipedia.org/wiki/%E8%A8%98%E6%86%B6';
    const result = await resolveMeta(wiki, io({ [encoded]: ok(webPage, encoded) }, saved));
    expect(result).toMatchObject({ status: 'ok', title: '\u8a18\u61b6 - Wikipedia', author: null });
    expect(saved).toEqual(['https://ja.wikipedia.org/img.png']);
  });

  it('X uses the oEmbed body and the URL author; the page image is used when available, ok without it', async () => {
    const saved: string[] = [];
    const withImage = await resolveMeta(X, io({ [X_OEMBED]: ok(xJson), [X]: ok(xPage, X) }, saved));
    expect(withImage).toMatchObject({ status: 'ok', title: 'just setting up my twttr', author: '@jack' });
    expect(saved).toEqual(['https://pbs.twimg.com/a.jpg']);
    const noImage = await resolveMeta(X, io({ [X_OEMBED]: ok(xJson), [X]: new Error('blocked') }));
    expect(noImage).toMatchObject({ status: 'ok', title: 'just setting up my twttr', thumbnail: null });
  });

  it('a short TikTok URL takes the author from the redirect target', async () => {
    const short = 'https://vm.tiktok.com/ZMabc/';
    const final = 'https://www.tiktok.com/@scout2015/video/1?x=1';
    const html = `<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">${JSON.stringify({
      __DEFAULT_SCOPE__: { 'webapp.video-detail': { itemInfo: { itemStruct: { desc: 'hi', video: { cover: 'https://c/x.image' } } } } },
    })}</script>`;
    const result = await resolveMeta(short, io({ [short]: ok(html, final) }));
    expect(result).toMatchObject({ status: 'ok', title: 'hi', author: '@scout2015', thumbnail: 'thumb.jpg' });
  });

  it('Instagram uses OGP; the author only when found', async () => {
    const ig = 'https://www.instagram.com/p/abc/';
    const page = '<meta property="og:title" content="Jane on Instagram: &quot;Hi&quot;">';
    expect(await resolveMeta(ig, io({ [ig]: ok(page, ig) }))).toMatchObject({ status: 'ok', author: 'Jane' });
    expect((await resolveMeta(ig, io({ [ig]: ok('<html></html>', ig) }))).status).toBe('failed');
  });
});

describe('failedMeta', () => {
  it('carries failed and a reason, and keeps the URL author', () => {
    expect(failedMeta(X, new Error('timed out'))).toMatchObject({ status: 'failed', error: 'timed out', author: '@jack' });
  });
});
