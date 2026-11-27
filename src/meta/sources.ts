/** 取得元ごとの応答の読み取り（純粋）。形が違うときは null を返し、例外にしない。 */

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

/** YouTube の oEmbed の応答 */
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

/** X の oEmbed の応答。本文（最初の段落）をタイトルにする。 */
export function parseXOembed(json: unknown): Found {
  const html = text(record(json)?.html);
  const paragraph = html ? /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(html) : null;
  if (!paragraph) return EMPTY;
  const body = tidy(decodeEntities(paragraph[1].replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')));
  return { ...EMPTY, title: body || null };
}

/** TikTok のページ内 JSON（`__UNIVERSAL_DATA_FOR_REHYDRATION__`）。無い・形が違うときは空。 */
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

/** Instagram の og:title（「<名前> on Instagram: …」）からの発信者。取れたときだけ。 */
export function instagramAuthor(ogTitle: string | null): string | null {
  const match = ogTitle ? /^(.+?) on Instagram\b/.exec(ogTitle) : null;
  return match ? match[1].trim() : null;
}

/** X・TikTok の URL に含まれる発信者（`@handle`）。無ければ null。 */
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

/** 日本語など ASCII 以外の文字だけを %XX にする（既にある % は触らない）。 */
export function encodeNonAscii(url: string): string {
  return url.replace(/[^\x00-\x7F]+/g, (run) => encodeURIComponent(run));
}

/** サムネイルの保存名。拡張子は URL のパスから、無ければ jpg。 */
export function thumbnailFileName(id: string, imageUrl: string): string {
  const extension = /\.(jpe?g|png|webp|gif)(?:[?#]|$)/i.exec(imageUrl)?.[1].toLowerCase();
  return `${id}.${extension ?? 'jpg'}`;
}
