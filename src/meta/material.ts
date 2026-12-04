/** The material for tagging taken from a page or a caption (pure). Nothing is invented: what is not there stays empty. */

import { decodeEntities, metaTags, tidy, type MetaTags } from './html';
import { MAX_MATERIAL_ITEMS, MAX_SCAN_CHARS } from './limits';

export const MAX_MATERIAL_CHARS = 300;

export type Material = { firstParagraph: string; pageTags: string[]; hashtags: string[] };

export const EMPTY_MATERIAL: Material = { firstParagraph: '', pageTags: [], hashtags: [] };

const CJK = /[\u3040-\u30ff\u3400-\u9fff]/;
const UNWANTED_PARAGRAPH =
  /cookie|javascript|ログイン|会員登録|copyright|©|all rights reserved|無断転載|サインイン|sign in|subscribe/i;
const SKIPPED_NAMES = ['script', 'style', 'noscript', 'nav', 'header', 'footer', 'aside', 'form', 'svg', 'figure', 'table'];
const BLOCK_START = new RegExp(`<!--|<(${SKIPPED_NAMES.join('|')})\\b`, 'gi');
const PARAGRAPH_TEXT_CHARS = 5000;
const HASHTAG = /[#＃]([\p{L}\p{N}_ー]*[\p{L}_ー][\p{L}\p{N}_ー]*)/gu;

const clip = (text: string) => [...text].slice(0, MAX_MATERIAL_CHARS).join('');

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].slice(0, MAX_MATERIAL_ITEMS);
}

function splitList(value: string): string[] {
  return value.split(/[,、，]/).map(tidy).filter(Boolean);
}

/**
 * Removes comments and the skipped elements (script, nav, ...) in one pass. Each closing mark is searched with a
 * forward scan, and a mark that does not exist is remembered, so hostile input with many unclosed blocks stays linear.
 * An unclosed block is left as it is.
 */
function stripBlocks(html: string): string {
  const parts: string[] = [];
  const closers = new Map<string, RegExp>();
  const missing = new Set<string>();
  let position = 0;
  BLOCK_START.lastIndex = 0;
  for (let found = BLOCK_START.exec(html); found; found = BLOCK_START.exec(html)) {
    const name = found[1]?.toLowerCase() ?? '!--';
    if (missing.has(name)) continue;
    let closer = closers.get(name);
    if (!closer) {
      closer = new RegExp(name === '!--' ? '-->' : `</${name}\\s*>`, 'gi');
      closers.set(name, closer);
    }
    closer.lastIndex = found.index + found[0].length;
    const end = closer.exec(html);
    if (!end) {
      missing.add(name);
      continue;
    }
    parts.push(html.slice(position, found.index), ' ');
    position = end.index + end[0].length;
    BLOCK_START.lastIndex = position;
  }
  parts.push(html.slice(position));
  return parts.join('');
}

/** The first body paragraph long enough to be a sentence (25 characters for Japanese, 50 otherwise), without boilerplate. */
export function firstParagraph(html: string): string {
  let body = stripBlocks(html.slice(0, MAX_SCAN_CHARS));
  const start = [/<article\b/i, /id="mw-content-text"/i, /<main\b/i, /<body\b/i]
    .map((pattern) => pattern.exec(body)?.index ?? -1)
    .find((index) => index >= 0);
  body = body.slice(start ?? 0);
  const open = /<p\b[^>]{0,500}>/gi;
  const close = /<\/p>/gi;
  for (let found = open.exec(body); found; found = open.exec(body)) {
    const from = found.index + found[0].length;
    close.lastIndex = from;
    const end = close.exec(body);
    if (!end) break; // no later paragraph can be closed either
    open.lastIndex = end.index + end[0].length;
    const inner = body.slice(from, Math.min(end.index, from + PARAGRAPH_TEXT_CHARS));
    const text = tidy(decodeEntities(inner.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]{0,500}>/g, ''))).replace(/\[\d+\]/g, '');
    if ([...text].length < (CJK.test(text) ? 25 : 50) || UNWANTED_PARAGRAPH.test(text)) continue;
    return clip(text);
  }
  return '';
}

/** `keywords`, `news_keywords`, `article:tag`, `og:video:tag` and `video:tag`, in this order, without duplicates. */
export function pageTags(html: string, meta: MetaTags = metaTags(html)): string[] {
  const { first, all } = meta;
  const lists = [first.get('keywords') ?? first.get('news_keywords') ?? ''].flatMap(splitList);
  const tags = ['article:tag', 'og:video:tag', 'video:tag'].flatMap((key) => (all.get(key) ?? []).flatMap(splitList));
  return unique([...lists, ...tags].map(clip));
}

/** `#tag` words in the texts (a full-width ＃ too), written with a half-width #. */
export function hashtagsIn(...texts: (string | null)[]): string[] {
  return unique(texts.flatMap((text) => [...(text ?? '').matchAll(HASHTAG)].map((match) => clip(`#${match[1]}`))));
}

/** The material of an HTML page: its first paragraph and its tags. */
export function pageMaterial(
  html: string,
  meta: MetaTags = metaTags(html),
): Pick<Material, 'firstParagraph' | 'pageTags'> {
  return { firstParagraph: firstParagraph(html), pageTags: pageTags(html, meta) };
}
