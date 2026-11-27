/** Fetches one item's metadata and decides its status. Requests and the thumbnail save come in as arguments (pure). */

import { parseUrl, platformOf } from '../lib/url';
import { parseMeta } from './html';
import {
  authorFromUrl,
  encodeNonAscii,
  instagramAuthor,
  parseTikTokPage,
  parseXOembed,
  parseYouTubeOembed,
  type Found,
} from './sources';

export type FetchedPage = {
  status: number;
  text: string;
  /** The final URL after redirects */
  url: string;
};

export type MetaIo = {
  get(url: string): Promise<FetchedPage>;
  /** Downloads and saves the image, and returns the saved name. */
  saveThumbnail(imageUrl: string): Promise<string>;
};

export type MetaResult = {
  title: string | null;
  author: string | null;
  description: string | null;
  /** File name of the saved thumbnail */
  thumbnail: string | null;
  status: 'ok' | 'failed';
  /** Why it failed (for logging and reporting) */
  error: string | null;
};

async function getOk(io: MetaIo, url: string): Promise<FetchedPage> {
  const page = await io.get(url);
  if (page.status < 200 || page.status >= 300) throw new Error(`HTTP ${page.status}: ${url}`);
  return page;
}

async function lookup(url: string, io: MetaIo): Promise<Found> {
  const host = parseUrl(url)?.host ?? '';
  switch (platformOf(host)) {
    case 'youtube': {
      const page = await getOk(io, `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`);
      return parseYouTubeOembed(JSON.parse(page.text));
    }
    case 'x': {
      const page = await getOk(io, `https://publish.x.com/oembed?url=${encodeURIComponent(url)}`);
      const found = parseXOembed(JSON.parse(page.text));
      // The image is used when available. A failed page fetch is not a failure if the main source (oEmbed) worked.
      try {
        const html = await getOk(io, encodeNonAscii(url));
        return { ...found, imageUrl: parseMeta(html.text, html.url).imageUrl };
      } catch {
        return found;
      }
    }
    case 'tiktok': {
      const page = await getOk(io, encodeNonAscii(url));
      const found = parseTikTokPage(page.text);
      return { ...found, author: authorFromUrl(page.url) ?? found.author };
    }
    case 'instagram': {
      const page = await getOk(io, encodeNonAscii(url));
      const meta = parseMeta(page.text, page.url);
      return { ...meta, author: instagramAuthor(meta.title) };
    }
    case 'web': {
      const page = await getOk(io, encodeNonAscii(url));
      return { ...parseMeta(page.text, page.url), author: null };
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
    status: 'failed',
    error: error instanceof Error ? error.message : String(error),
  };
}

/**
 * Failed on a request failure, an HTTP error, a missing title from the main source, or a
 * thumbnail save failure. Values obtained so far are kept. A missing source image alone is ok.
 */
export async function resolveMeta(url: string, io: MetaIo): Promise<MetaResult> {
  const result: MetaResult = { ...failedMeta(url, ''), status: 'ok', error: null };
  try {
    const found = await lookup(url, io);
    result.title = found.title;
    result.author = found.author ?? result.author;
    result.description = found.description;
    if (!found.title) throw new Error(`no title found: ${url}`);
    if (found.imageUrl) result.thumbnail = await io.saveThumbnail(found.imageUrl);
  } catch (e) {
    result.status = 'failed';
    result.error = e instanceof Error ? e.message : String(e);
  }
  return result;
}
