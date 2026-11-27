/** HTML からの抽出（純粋。DOM に依存しない）。OGP → Twitter カード → <title> の順。 */

const NAMED_ENTITIES = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
  ['nbsp', ' '],
]);

/** 名前付き（主なもの）・10進・16進の文字参照を戻す。解釈できないものはそのまま残す。 */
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

/** 空白を1つにまとめ、前後を除く。 */
export function tidy(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const META_TAG = /<meta\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

/** `<meta>` の property / name → content。同じキーは先に出たものを使う。値の無いものは含めない。 */
function metaTags(html: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const tag of html.matchAll(META_TAG)) {
    const attributes = new Map<string, string>();
    for (const attribute of tag[1].matchAll(ATTRIBUTE)) {
      const key = attribute[1].toLowerCase();
      if (!attributes.has(key)) attributes.set(key, attribute[2] ?? attribute[3] ?? attribute[4] ?? '');
    }
    const key = (attributes.get('property') ?? attributes.get('name'))?.toLowerCase();
    const content = tidy(decodeEntities(attributes.get('content') ?? ''));
    if (key && content && !found.has(key)) found.set(key, content);
  }
  return found;
}

/** href を pageUrl を基準に http(s) の絶対 URL にする。解釈できなければ null。 */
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
};

function firstOf(tags: Map<string, string>, keys: string[]): string | null {
  for (const key of keys) {
    const value = tags.get(key);
    if (value) return value;
  }
  return null;
}

export function parseMeta(html: string, pageUrl: string): PageMeta {
  const tags = metaTags(html);
  const titleTag = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const image = firstOf(tags, ['og:image', 'twitter:image', 'twitter:image:src']);
  return {
    title: firstOf(tags, ['og:title', 'twitter:title']) ?? (titleTag ? tidy(decodeEntities(titleTag[1])) || null : null),
    description: firstOf(tags, ['og:description', 'twitter:description', 'description']),
    imageUrl: image ? absoluteUrl(image, pageUrl) : null,
  };
}
