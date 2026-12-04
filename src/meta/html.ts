/** Extraction from HTML (pure; no DOM). Order: OGP, Twitter card, <title>. */

import { MAX_MATERIAL_ITEMS, MAX_META_TAGS, MAX_SCAN_CHARS } from './limits';

const NAMED_ENTITIES = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
  ['nbsp', ' '],
]);

/** Restores named (the main ones), decimal and hexadecimal character references. Unreadable ones stay as they are. */
export function decodeEntities(text: string): string {
  return text.replace(
    /&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([a-zA-Z]+));/g,
    (match, decimal?: string, hex?: string, name?: string) => {
      if (name) return NAMED_ENTITIES.get(name) ?? match;
      const code = decimal !== undefined ? parseInt(decimal, 10) : parseInt(hex ?? '', 16);
      const valid = code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
      return valid ? String.fromCodePoint(code) : match;
    },
  );
}

/** Collapses whitespace into one space and trims. */
export function tidy(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const META_TAG = /<meta\b((?:[^>"']|"[^"]{0,2000}"|'[^']{0,2000}'){0,500})>/gi;
const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

export type MetaTags = { first: Map<string, string>; all: Map<string, string[]> };

/**
 * `<meta>` property / name to content, read once per page from the first MAX_SCAN_CHARS characters (at most MAX_META_TAGS tags).
 * `first` keeps the first of the same key; `all` keeps up to MAX_MATERIAL_ITEMS values per key. Empty values are left out.
 */
export function metaTags(html: string): MetaTags {
  const first = new Map<string, string>();
  const all = new Map<string, string[]>();
  let count = 0;
  for (const tag of html.slice(0, MAX_SCAN_CHARS).matchAll(META_TAG)) {
    if (++count > MAX_META_TAGS) break;
    const attributes = new Map<string, string>();
    for (const attribute of tag[1].matchAll(ATTRIBUTE)) {
      const key = attribute[1].toLowerCase();
      if (!attributes.has(key)) attributes.set(key, attribute[2] ?? attribute[3] ?? attribute[4] ?? '');
    }
    const key = (attributes.get('property') ?? attributes.get('name'))?.toLowerCase();
    const content = tidy(decodeEntities(attributes.get('content') ?? ''));
    if (!key || !content) continue;
    if (!first.has(key)) first.set(key, content);
    const values = all.get(key) ?? [];
    if (values.length < MAX_MATERIAL_ITEMS) values.push(content);
    all.set(key, values);
  }
  return { first, all };
}

/** Resolves href against pageUrl into an absolute http(s) URL, or null if unreadable. */
export function absoluteUrl(href: string, pageUrl: string): string | null {
  if (/^https?:\/\//i.test(href)) return href;
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return null;
  const origin = /^(https?:)\/\/[^/?#]+/i.exec(pageUrl);
  if (!origin) return null;
  if (href.startsWith('//')) return `${origin[1]}${href}`;
  if (href.startsWith('/')) return `${origin[0]}${href}`;
  const directory = pageUrl.slice(origin[0].length).replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  return `${origin[0]}${directory || '/'}${href}`;
}

export type PageMeta = {
  title: string | null;
  description: string | null;
  imageUrl: string | null;
  /** `og:site_name` only (not `twitter:site`, which is an account name) */
  siteName: string | null;
};

function firstOf(tags: Map<string, string>, keys: string[]): string | null {
  for (const key of keys) {
    const value = tags.get(key);
    if (value) return value;
  }
  return null;
}

export function parseMeta(html: string, pageUrl: string, meta: MetaTags = metaTags(html)): PageMeta {
  const tags = meta.first;
  const titleTag = /<title\b[^>]{0,500}>([\s\S]{0,2000}?)<\/title>/i.exec(html.slice(0, MAX_SCAN_CHARS));
  const image = firstOf(tags, ['og:image', 'twitter:image', 'twitter:image:src']);
  return {
    title: firstOf(tags, ['og:title', 'twitter:title']) ?? (titleTag ? tidy(decodeEntities(titleTag[1])) || null : null),
    description: firstOf(tags, ['og:description', 'twitter:description', 'description']),
    imageUrl: image ? absoluteUrl(image, pageUrl) : null,
    siteName: tags.get('og:site_name') ?? null,
  };
}
