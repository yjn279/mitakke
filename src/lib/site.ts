/** Site names (pure; no React Native / Expo). */

import type { Item } from '../db';
import { domainOf, parseUrl, platformOf, type Platform } from './url';

/** A site name is cut to this many characters. */
export const SITE_NAME_MAX_LENGTH = 24;

const PLATFORM_NAMES: Record<Exclude<Platform, 'web'>, string> = {
  youtube: 'YouTube',
  x: 'X',
  tiktok: 'TikTok',
  instagram: 'Instagram',
};

/** Two-part endings of a domain (the registered name is the label before them). */
const SECOND_LEVEL_SUFFIXES = new Set([
  'co.jp', 'ne.jp', 'or.jp', 'ac.jp', 'go.jp', 'ed.jp', 'ad.jp',
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk',
  'com.au', 'net.au', 'org.au',
  'co.nz', 'co.kr', 'or.kr', 'com.cn', 'net.cn', 'org.cn',
  'com.tw', 'com.hk', 'com.sg', 'com.br', 'com.mx', 'co.in', 'co.id', 'co.th', 'co.za',
]);

function truncate(name: string): string {
  const chars = [...name];
  return chars.length > SITE_NAME_MAX_LENGTH ? chars.slice(0, SITE_NAME_MAX_LENGTH).join('') : name;
}

/** `www.example.com` -> `Example`, `blog.example.co.jp` -> `Example`. */
function nameFromDomain(domain: string): string {
  if (/^\d+(\.\d+){3}$/.test(domain)) return domain;
  const labels = domain.split('.').filter(Boolean);
  const suffixLength = labels.length > 2 && SECOND_LEVEL_SUFFIXES.has(labels.slice(-2).join('.')) ? 2 : 1;
  const registered = labels.length > suffixLength ? labels[labels.length - suffixLength - 1] : (labels[0] ?? '');
  const [first = '', ...rest] = [...registered];
  return `${first.toUpperCase()}${rest.join('')}`;
}

/**
 * The site name of a URL: a fixed name for YouTube, X, TikTok and Instagram; otherwise the page's `og:site_name`
 * (already tidied, empty counts as none), otherwise a name made from the domain.
 */
export function siteName(url: string, ogSiteName: string | null): string {
  const host = parseUrl(url)?.host ?? '';
  const platform = platformOf(host);
  if (platform !== 'web') return PLATFORM_NAMES[platform];
  const og = ogSiteName?.trim() ?? '';
  return truncate(og !== '' ? og : nameFromDomain(domainOf(host)));
}

/** A site name with its surrounding spaces removed and each run of inner whitespace made one space. */
function tidyName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/** What makes two site names the same site: the tidied name without case. */
export function siteKeyOf(name: string): string {
  return tidyName(name).toLowerCase();
}

/** The name to show for an item: its recorded site, or (before it was fetched) one made from the platform and domain. */
export function siteLabel(item: Pick<Item, 'site' | 'platform' | 'domain'>): string {
  if (item.site !== '') return item.site;
  return item.platform !== 'web' ? PLATFORM_NAMES[item.platform] : truncate(nameFromDomain(item.domain));
}

/**
 * The name to show for a site, given the items that belong to it: the spelling (tidied) most of them use.
 * Equal counts go to the spelling of the most recent item, and then to the one that sorts first, so that
 * the result does not depend on the order of `items`.
 */
export function commonSiteName(items: Pick<Item, 'site' | 'platform' | 'domain' | 'savedAt'>[]): string {
  const spellings = new Map<string, { count: number; newest: number }>();
  for (const item of items) {
    const name = tidyName(siteLabel(item));
    const seen = spellings.get(name);
    if (seen) {
      seen.count += 1;
      seen.newest = Math.max(seen.newest, item.savedAt);
    } else {
      spellings.set(name, { count: 1, newest: item.savedAt });
    }
  }
  const ranked = [...spellings].sort(
    ([nameA, a], [nameB, b]) => b.count - a.count || b.newest - a.newest || (nameA < nameB ? -1 : nameA > nameB ? 1 : 0),
  );
  const first = ranked[0];
  if (!first) throw new Error('commonSiteName needs at least one item');
  return first[0];
}
