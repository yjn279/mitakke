/** Extraction from HTML (pure; no DOM). Order: OGP, Twitter card, <title>. */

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

const META_TAG = /<meta\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

/** `<meta>` property / name to content. `first` keeps the first of the same key; `all` keeps every value. Empty values are left out. */
export function metaTags(html: string): { first: Map<string, string>; all: Map<string, string[]> } {
  const first = new Map<string, string>();
  const all = new Map<string, string[]>();
  for (const tag of html.matchAll(META_TAG)) {
    const attributes = new Map<string, string>();
    for (const attribute of tag[1].matchAll(ATTRIBUTE)) {
      const key = attribute[1].toLowerCase();
      if (!attributes.has(key)) attributes.set(key, attribute[2] ?? attribute[3] ?? attribute[4] ?? '');
    }
    const key = (attributes.get('property') ?? attributes.get('name'))?.toLowerCase();
    const content = tidy(decodeEntities(attributes.get('content') ?? ''));
    if (!key || !content) continue;
    if (!first.has(key)) first.set(key, content);
    all.set(key, [...(all.get(key) ?? []), content]);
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

export function parseMeta(html: string, pageUrl: string): PageMeta {
  const tags = metaTags(html).first;
  const titleTag = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const image = firstOf(tags, ['og:image', 'twitter:image', 'twitter:image:src']);
  return {
    title: firstOf(tags, ['og:title', 'twitter:title']) ?? (titleTag ? tidy(decodeEntities(titleTag[1])) || null : null),
    description: firstOf(tags, ['og:description', 'twitter:description', 'description']),
    imageUrl: image ? absoluteUrl(image, pageUrl) : null,
    siteName: tags.get('og:site_name') ?? null,
  };
}
