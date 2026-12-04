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

/** The author from the Instagram og:title (`<name> on Instagram: ...`), only when found. */
export function instagramAuthor(ogTitle: string | null): string | null {
  const match = ogTitle ? /^(.+?) on Instagram\b/.exec(ogTitle) : null;
  return match ? match[1].trim() : null;
}

/** The description every YouTube page carries when the video has none of its own. It says nothing about the video. */
export const YOUTUBE_GENERIC_DESCRIPTION =
  'Enjoy the videos and music you love, upload original content, and share it all with friends, family, and the world on YouTube.';

/** The caption (`"desc"`) in the JSON a TikTok video page embeds. Null when absent; throws if the JSON string is unreadable. */
export function tiktokCaption(html: string): string | null {
  const match = /"desc":("(?:[^"\\]|\\.)+")/.exec(html);
  if (!match) return null;
  const caption = tidy(JSON.parse(match[1]) as string);
  return caption || null;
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

/** The URL to request: non-ASCII is percent-encoded and http becomes https (http is blocked). The saved URL never changes. */
export function fetchUrl(url: string): string {
  return encodeNonAscii(url).replace(/^http:\/\//i, 'https://');
}

/** The saved thumbnail name. The extension comes from the URL path, else jpg. */
export function thumbnailFileName(id: string, imageUrl: string): string {
  const extension = /\.(jpe?g|png|webp|gif)(?:[?#]|$)/i.exec(imageUrl)?.[1].toLowerCase();
  return `${id}.${extension ?? 'jpg'}`;
}
