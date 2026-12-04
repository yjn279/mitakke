/** The material for tagging taken from a page or a caption (pure). Nothing is invented: what is not there stays empty. */

import { decodeEntities, metaTags, tidy } from './html';

export const MAX_MATERIAL_CHARS = 300;
export const MAX_MATERIAL_ITEMS = 12;

export type Material = { firstParagraph: string; pageTags: string[]; hashtags: string[] };

export const EMPTY_MATERIAL: Material = { firstParagraph: '', pageTags: [], hashtags: [] };

const CJK = /[぀-ヿ㐀-鿿]/;
const UNWANTED_PARAGRAPH =
  /cookie|javascript|ログイン|会員登録|copyright|©|all rights reserved|無断転載|サインイン|sign in|subscribe/i;
const SKIPPED_BLOCKS = /<(script|style|noscript|nav|header|footer|aside|form|svg|figure|table)\b[\s\S]*?<\/\1>/gi;
const HASHTAG = /[#＃]([\p{L}\p{N}_ー]*[\p{L}_ー][\p{L}\p{N}_ー]*)/gu;

const clip = (text: string) => [...text].slice(0, MAX_MATERIAL_CHARS).join('');

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].slice(0, MAX_MATERIAL_ITEMS);
}

function splitList(value: string): string[] {
  return value.split(/[,、，]/).map(tidy).filter(Boolean);
}

/** The first body paragraph long enough to be a sentence (25 characters for Japanese, 50 otherwise), without boilerplate. */
export function firstParagraph(html: string): string {
  let body = html.replace(/<!--[\s\S]*?-->/g, '').replace(SKIPPED_BLOCKS, ' ');
  const start = [/<article\b/i, /id="mw-content-text"/i, /<main\b/i, /<body\b/i]
    .map((pattern) => pattern.exec(body)?.index ?? -1)
    .find((index) => index >= 0);
  body = body.slice(start ?? 0);
  for (const paragraph of body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const text = tidy(decodeEntities(paragraph[1].replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ''))).replace(
      /\[\d+\]/g,
      '',
    );
    if ([...text].length < (CJK.test(text) ? 25 : 50) || UNWANTED_PARAGRAPH.test(text)) continue;
    return clip(text);
  }
  return '';
}

/** `keywords`, `news_keywords`, `article:tag`, `og:video:tag` and `video:tag`, in this order, without duplicates. */
export function pageTags(html: string): string[] {
  const { first, all } = metaTags(html);
  const lists = [first.get('keywords') ?? first.get('news_keywords') ?? ''].flatMap(splitList);
  const tags = ['article:tag', 'og:video:tag', 'video:tag'].flatMap((key) => (all.get(key) ?? []).flatMap(splitList));
  return unique([...lists, ...tags].map(clip));
}

/** `#tag` words in the texts (a full-width ＃ too), written with a half-width #. */
export function hashtagsIn(...texts: (string | null)[]): string[] {
  return unique(texts.flatMap((text) => [...(text ?? '').matchAll(HASHTAG)].map((match) => clip(`#${match[1]}`))));
}

/** The material of an HTML page: its first paragraph and its tags. */
export function pageMaterial(html: string): Pick<Material, 'firstParagraph' | 'pageTags'> {
  return { firstParagraph: firstParagraph(html), pageTags: pageTags(html) };
}
