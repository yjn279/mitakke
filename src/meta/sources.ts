/** Reads each source's response (pure). An unexpected shape returns null, never throws. */

import { decodeEntities, tidy } from './html';
import { parseUrl, platformOf } from '../lib/url';

export type Found = {
  title: string | null;
  author: string | null;
  description: string | null;
  imageUrl: string | null;
};

const EMPTY: Found = { title: null, author: null, description: null, imageUrl: null };

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** The YouTube oEmbed response */
export function parseYouTubeOembed(json: unknown): Found {
  const body = record(json);
  if (!body) return EMPTY;
  return {
    ...EMPTY,
    title: text(body.title),
    author: text(body.author_name),
    imageUrl: text(body.thumbnail_url),
  };
}

/** The X oEmbed response. The body (first paragraph) becomes the title. */
export function parseXOembed(json: unknown): Found {
  const html = text(record(json)?.html);
  const paragraph = html ? /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(html) : null;
  if (!paragraph) return EMPTY;
  const body = tidy(decodeEntities(paragraph[1].replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')));
  return { ...EMPTY, title: body || null };
}

/** The JSON in a TikTok page (`__UNIVERSAL_DATA_FOR_REHYDRATION__`). Empty when missing or malformed. */
export function parseTikTokPage(html: string): Found {
  const script = /<script\b[^>]*\bid="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (!script) return EMPTY;
  let data: unknown;
  try {
    data = JSON.parse(script[1]);
  } catch {
    return EMPTY;
  }
  const scope = record(record(data)?.__DEFAULT_SCOPE__);
  const item = record(record(record(scope?.['webapp.video-detail'])?.itemInfo)?.itemStruct);
  if (!item) return EMPTY;
  const uniqueId = text(record(item.author)?.uniqueId);
  return {
    ...EMPTY,
    title: text(item.desc),
    author: uniqueId ? `@${uniqueId}` : null,
    imageUrl: text(record(item.video)?.cover),
  };
}

/** The author from the Instagram og:title (`<name> on Instagram: ...`), only when found. */
export function instagramAuthor(ogTitle: string | null): string | null {
  const match = ogTitle ? /^(.+?) on Instagram\b/.exec(ogTitle) : null;
  return match ? match[1].trim() : null;
}

/** The author (`@handle`) in an X or TikTok URL, or null. */
export function authorFromUrl(url: string): string | null {
  const parsed = parseUrl(url);
  if (!parsed) return null;
  const platform = platformOf(parsed.host);
  if (platform === 'x') {
    const handle = /^\/([A-Za-z0-9_]{1,15})\/status\//.exec(parsed.path)?.[1];
    return handle && handle.toLowerCase() !== 'i' ? `@${handle}` : null;
  }
  if (platform === 'tiktok') {
    const handle = /^\/@([^/]+)/.exec(parsed.path)?.[1];
    return handle ? `@${handle}` : null;
  }
  return null;
}

/** Percent-encodes only non-ASCII characters (existing % are left alone). */
export function encodeNonAscii(url: string): string {
  return url.replace(/[^\x00-\x7F]+/g, (run) => encodeURIComponent(run));
}

/** The saved thumbnail name. The extension comes from the URL path, else jpg. */
export function thumbnailFileName(id: string, imageUrl: string): string {
  const extension = /\.(jpe?g|png|webp|gif)(?:[?#]|$)/i.exec(imageUrl)?.[1].toLowerCase();
  return `${id}.${extension ?? 'jpg'}`;
}
