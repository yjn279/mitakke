/** Fetches one item's metadata and decides its status. Requests and the thumbnail save come in as arguments (pure). */

import { siteName } from '../lib/site';
import { parseUrl, platformOf } from '../lib/url';
import { ContentError, TransientError } from './errors';
import { parseMeta } from './html';
import type { BodyKind } from './body';
import {
  authorFromUrl,
  fetchUrl,
  instagramAuthor,
  parseXOembed,
  parseYouTubeOembed,
  type Found,
} from './sources';

export type FetchedPage = {
  status: number;
  /** The body. Empty unless the status is 2xx. */
  text: string;
  /** The final URL after redirects */
  url: string;
};

export type MetaIo = {
  /**
   * Requests the URL and reads the body as `kind`. Throws a ContentError when the body cannot be used (wrong type, too large,
   * unreadable charset); any other throw is a network failure.
   */
  get(url: string, kind: BodyKind): Promise<FetchedPage>;
  /** Downloads and saves the image, and returns the saved name. */
  saveThumbnail(imageUrl: string): Promise<string>;
};

export type MetaResult = {
  title: string | null;
  author: string | null;
  description: string | null;
  /** File name of the saved thumbnail */
  thumbnail: string | null;
  /**
   * ok: done. failed: the content cannot be used (retried only when saved again).
   * retry: the network, a timeout, HTTP 5xx or 429 stopped it (retried at the next launch or return to the foreground).
   */
  status: 'ok' | 'failed' | 'retry';
  /** Site name decided by `siteName` (never empty for a readable URL) */
  site: string;
  /** Why it failed or retries, or why a part of an ok result is missing (for logging and reporting) */
  error: string | null;
};

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function getOk(io: MetaIo, url: string, kind: BodyKind): Promise<FetchedPage> {
  let page: FetchedPage;
  try {
    page = await io.get(url, kind);
  } catch (e) {
    throw e instanceof ContentError ? e : new TransientError(message(e));
  }
  if (page.status >= 200 && page.status < 300) return page;
  const error = `HTTP ${page.status}: ${url}`;
  throw page.status >= 500 || page.status === 429 ? new TransientError(error) : new ContentError(error);
}

async function lookup(
  url: string,
  io: MetaIo,
): Promise<{ found: Found; warning: string | null; ogSiteName?: string | null }> {
  const host = parseUrl(url)?.host ?? '';
  switch (platformOf(host)) {
    case 'youtube': {
      const page = await getOk(io, `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`, 'json');
      return { found: parseYouTubeOembed(JSON.parse(page.text)), warning: null };
    }
    case 'x': {
      const page = await getOk(io, `https://publish.x.com/oembed?url=${encodeURIComponent(url)}`, 'json');
      const found = parseXOembed(JSON.parse(page.text));
      // The image is used when available. A failed page fetch does not fail an item whose main source (oEmbed) worked, but its reason is kept.
      try {
        const html = await getOk(io, fetchUrl(url), 'html');
        return { found: { ...found, imageUrl: parseMeta(html.text, html.url).imageUrl }, warning: null };
      } catch (e) {
        return { found, warning: `X page fetch failed: ${message(e)}` };
      }
    }
    case 'tiktok': {
      // The author comes from the URL; a short URL needs its redirect target. There is no title: the shared text stands in.
      const author = authorFromUrl(url) ?? authorFromUrl((await getOk(io, fetchUrl(url), 'html')).url);
      return { found: { title: null, author, description: null, imageUrl: null }, warning: null };
    }
    case 'instagram': {
      const page = await getOk(io, fetchUrl(url), 'html');
      const meta = parseMeta(page.text, page.url);
      return { found: { ...meta, author: instagramAuthor(meta.title) }, warning: null };
    }
    case 'web': {
      const page = await getOk(io, fetchUrl(url), 'html');
      const meta = parseMeta(page.text, page.url);
      return { found: { ...meta, author: null }, warning: null, ogSiteName: meta.siteName };
    }
  }
}

/** The result of a failed fetch. The author decided by the URL is kept. */
export function failedMeta(url: string, error: unknown): MetaResult {
  return {
    title: null,
    author: authorFromUrl(url),
    description: null,
    thumbnail: null,
    site: siteName(url, null),
    status: 'failed',
    error: message(error),
  };
}

/**
 * Never throws. An unusable content (HTTP 4xx, wrong type, unreadable, missing title from the main source, thumbnail
 * save failure) is failed. A network failure, HTTP 5xx or 429, or an abort of `signal` (timeout) is retry. Values obtained
 * before the stop are kept. A missing source image alone is ok.
 */
export async function resolveMeta(url: string, io: MetaIo, signal?: AbortSignal): Promise<MetaResult> {
  const result: MetaResult = { ...failedMeta(url, ''), status: 'ok', error: null };
  try {
    const { found, warning, ogSiteName } = await lookup(url, io);
    result.site = siteName(url, ogSiteName ?? null);
    result.title = found.title;
    result.author = found.author ?? result.author;
    result.description = found.description;
    result.error = warning;
    if (!found.title && platformOf(parseUrl(url)?.host ?? '') !== 'tiktok') {
      throw new ContentError(`no title found: ${url}`);
    }
    if (found.imageUrl) result.thumbnail = await io.saveThumbnail(found.imageUrl);
  } catch (e) {
    result.status = e instanceof TransientError || signal?.aborted ? 'retry' : 'failed';
    result.error = message(e);
  }
  return result;
}
