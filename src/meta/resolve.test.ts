import { readFileSync } from 'fs';
import { join } from 'path';

import { ContentError } from './errors';
import { failedMeta, resolveMeta, type FetchedPage, type MetaIo } from './resolve';

const ytJson = JSON.stringify({
  title: 'Me at the zoo',
  author_name: 'jawed',
  thumbnail_url: 'https://i.ytimg.com/vi/x/hqdefault.jpg',
});
const xJson = JSON.stringify({ html: '<blockquote><p>just setting up my twttr</p></blockquote>' });
const xPage = '<meta property="og:image" content="https://pbs.twimg.com/a.jpg">';
const webPage = '<meta property="og:title" content="\u8a18\u61b6 - Wikipedia"><meta property="og:image" content="/img.png">';

const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name), 'utf8');

type Route = FetchedPage | Error;

function io(routes: Record<string, Route>, saved: string[] = [], thumbnailError?: Error, requested: string[] = []): MetaIo {
  return {
    async get(url) {
      requested.push(url);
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
    const result = await resolveMeta(YT, io({ [YT_OEMBED]: ok(ytJson), [YT]: ok(fixture('youtube-watch.html'), YT) }, saved));
    expect(result).toEqual({
      title: 'Me at the zoo',
      author: 'jawed',
      description: null,
      material: { firstParagraph: '', pageTags: ['zoo', 'elephants', 'jawed'], hashtags: [] },
      thumbnail: 'thumb.jpg',
      status: 'ok',
      site: 'YouTube',
      error: null,
    });
    expect(saved).toEqual(['https://i.ytimg.com/vi/x/hqdefault.jpg']);
  });

  it('a network failure is retry, not failed; the author from the URL stays', async () => {
    const result = await resolveMeta(X, io({ [X_OEMBED]: new Error('Network request failed') }));
    expect(result).toMatchObject({ status: 'retry', title: null, author: '@jack', error: 'Network request failed' });
  });

  it('HTTP 5xx and 429 are retry; other HTTP errors are failed', async () => {
    const status = async (code: number) =>
      (await resolveMeta(YT, io({ [YT_OEMBED]: { status: code, text: '', url: '' } }))).status;
    expect(await status(500)).toBe('retry');
    expect(await status(503)).toBe('retry');
    expect(await status(429)).toBe('retry');
    expect(await status(404)).toBe('failed');
    expect(await status(403)).toBe('failed');
    expect(await status(301)).toBe('failed');
    const result = await resolveMeta(YT, io({ [YT_OEMBED]: { status: 404, text: '', url: '' } }));
    expect(result.error).toContain('HTTP 404');
  });

  it('a ContentError from the request (wrong type, too large, unreadable charset) is failed', async () => {
    const web = 'https://example.com/';
    const result = await resolveMeta(web, io({ [web]: new ContentError('unsupported content-type "image/png"') }));
    expect(result).toMatchObject({ status: 'failed', error: 'unsupported content-type "image/png"' });
  });

  it('an abort (timeout) is retry and keeps the values obtained before it', async () => {
    const controller = new AbortController();
    const aborting: MetaIo = {
      get: io({ [YT_OEMBED]: ok(ytJson) }).get,
      async saveThumbnail() {
        controller.abort();
        throw new Error('aborted');
      },
    };
    const result = await resolveMeta(YT, aborting, controller.signal);
    expect(result).toMatchObject({ status: 'retry', title: 'Me at the zoo', author: 'jawed', thumbnail: null });
  });

  it('an abort during a request is retry', async () => {
    const controller = new AbortController();
    const hanging: MetaIo = {
      async get() {
        controller.abort();
        throw new DOMException('aborted', 'AbortError');
      },
      saveThumbnail: async () => 'x',
    };
    expect((await resolveMeta(YT, hanging, controller.signal)).status).toBe('retry');
  });

  it('a missing title from the main source is failed (YouTube, Web)', async () => {
    expect((await resolveMeta(YT, io({ [YT_OEMBED]: ok('{}') }))).status).toBe('failed');
    const web = 'https://example.com/';
    expect((await resolveMeta(web, io({ [web]: ok('<html></html>', web) }))).status).toBe('failed');
  });

  it('the site is recorded for success and failure: og:site_name, else the domain, else the fixed name', async () => {
    const web = 'https://www.example.com/a';
    const named = await resolveMeta(web, io({ [web]: ok('<title>T</title><meta property="og:site_name" content="My Blog">', web) }));
    expect(named).toMatchObject({ status: 'ok', site: 'My Blog' });
    const unnamed = await resolveMeta(web, io({ [web]: ok('<title>T</title>', web) }));
    expect(unnamed).toMatchObject({ status: 'ok', site: 'Example' });
    // A page without a title fails, but its og:site_name is still kept
    const noTitle = await resolveMeta(web, io({ [web]: ok('<meta property="og:site_name" content="My Blog">', web) }));
    expect(noTitle).toMatchObject({ status: 'failed', site: 'My Blog' });
    expect(await resolveMeta(web, io({ [web]: new Error('offline') }))).toMatchObject({ status: 'retry', site: 'Example' });
    expect(await resolveMeta(YT, io({ [YT_OEMBED]: new Error('offline') }))).toMatchObject({ status: 'retry', site: 'YouTube' });
    expect(failedMeta('https://blog.example.co.jp/', 'x').site).toBe('Example');
  });

  it('broken JSON is failed', async () => {
    expect((await resolveMeta(YT, io({ [YT_OEMBED]: ok('{oops') }))).status).toBe('failed');
  });

  it('a thumbnail save failure without an abort is failed; values so far stay', async () => {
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
    expect(withImage.error).toBeNull();
    const noImage = await resolveMeta(X, io({ [X_OEMBED]: ok(xJson), [X]: new Error('blocked') }));
    expect(noImage).toMatchObject({ status: 'ok', title: 'just setting up my twttr', thumbnail: null });
  });

  it('X keeps the reason when the page fetch fails, and stays ok', async () => {
    const network = await resolveMeta(X, io({ [X_OEMBED]: ok(xJson), [X]: new Error('blocked') }));
    expect(network).toMatchObject({ status: 'ok', error: 'X page fetch failed: blocked' });
    const http = await resolveMeta(X, io({ [X_OEMBED]: ok(xJson), [X]: { status: 403, text: '', url: X } }));
    expect(http).toMatchObject({ status: 'ok' });
    expect(http.error).toContain('HTTP 403');
  });

  it('TikTok takes the author from the URL and the caption from the page; there is no title', async () => {
    const tiktok = 'https://www.tiktok.com/@scout2015/video/1';
    const result = await resolveMeta(tiktok, io({ [tiktok]: ok(fixture('tiktok.html'), tiktok) }));
    expect(result).toMatchObject({
      status: 'ok',
      title: null,
      author: '@scout2015',
      description: 'Cooking pasta tonight \u{1F35D} #pasta #\u30ec\u30b7\u30d4 "quick"',
      material: { firstParagraph: '', pageTags: [], hashtags: ['#pasta', '#\u30ec\u30b7\u30d4'] },
      error: null,
    });
  });

  it('TikTok stays ok with the reason kept when the page fails but the URL names the author', async () => {
    const tiktok = 'https://www.tiktok.com/@scout2015/video/1';
    const result = await resolveMeta(tiktok, io({ [tiktok]: new Error('blocked') }));
    expect(result).toMatchObject({ status: 'ok', author: '@scout2015', description: null, error: 'TikTok page fetch failed: blocked' });
  });

  it('YouTube stays ok with the reason kept when the watch page fails', async () => {
    const result = await resolveMeta(YT, io({ [YT_OEMBED]: ok(ytJson), [YT]: { status: 429, text: '', url: YT } }));
    expect(result).toMatchObject({ status: 'ok', description: null, material: { pageTags: [] } });
    expect(result.error).toContain('YouTube page fetch failed: HTTP 429');
  });

  it('Web keeps the paragraph, tags and hashtags; a page without material stays empty', async () => {
    const web = 'https://example.com/fuji';
    const full = await resolveMeta(web, io({ [web]: ok(fixture('article.html'), web) }));
    expect(full.material.hashtags).toEqual(['#登山', '#Fuji', '#富士山']);
    expect(full.material.pageTags).toContain('日本百名山');
    expect(full.material.firstParagraph.startsWith('富士山の吉田ルート')).toBe(true);
    const bare = await resolveMeta(web, io({ [web]: ok(fixture('bare.html'), web) }));
    expect(bare).toMatchObject({ status: 'ok', material: { firstParagraph: '', pageTags: [], hashtags: [] } });
  });

  it('X takes hashtags from the post text', async () => {
    const json = JSON.stringify({ html: '<blockquote><p>Setting up #twttr \uff03\u30c6\u30b9\u30c8</p></blockquote>' });
    const result = await resolveMeta(X, io({ [X_OEMBED]: ok(json), [X]: ok(xPage, X) }));
    expect(result.material).toEqual({ firstParagraph: '', pageTags: [], hashtags: ['#twttr', '#\u30c6\u30b9\u30c8'] });
  });

  it('a failed fetch has empty material', async () => {
    expect((await resolveMeta(YT, io({ [YT_OEMBED]: { status: 404, text: '', url: '' } }))).material).toEqual({
      firstParagraph: '',
      pageTags: [],
      hashtags: [],
    });
  });

  it('a short TikTok URL takes the author from the redirect target', async () => {
    const short = 'https://vm.tiktok.com/ZMabc/';
    const final = 'https://www.tiktok.com/@scout2015/video/1?x=1';
    const result = await resolveMeta(short, io({ [short]: ok('<html></html>', final) }));
    expect(result).toMatchObject({ status: 'ok', title: null, author: '@scout2015' });
    const unresolved = await resolveMeta(short, io({ [short]: new Error('offline') }));
    expect(unresolved.status).toBe('retry');
  });

  it('an http URL is requested as https; the saved URL is not touched', async () => {
    const requested: string[] = [];
    await resolveMeta('http://example.com/a', io({ 'https://example.com/a': ok('<title>T</title>', 'https://example.com/a') }, [], undefined, requested));
    expect(requested).toEqual(['https://example.com/a']);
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
