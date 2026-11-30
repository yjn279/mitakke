/** Filtering saved items by site (pure; no React Native / Expo). */

import type { Item } from '../db';
import { commonSiteName, siteKeyOf, siteLabel } from './site';

/** What decides the site of an item */
type SiteItem = Pick<Item, 'site' | 'platform' | 'domain' | 'savedAt'>;

export type SiteOption<T extends SiteItem> = {
  /** The site name without case and surrounding spaces; two items are the same site when their keys match */
  key: string;
  /** The spelling most of the site's items use; equal counts go to the most recent item's */
  name: string;
  count: number;
  /** The newest item of the site, for its colour */
  newest: T;
};

/** The key that identifies a site: its name, ignoring case and surrounding spaces. */
export function siteKey(item: SiteItem): string {
  return siteKeyOf(siteLabel(item));
}

/** The sites among the items, the one with the most items first (equal counts by name). */
export function siteOptions<T extends SiteItem>(items: T[]): SiteOption<T>[] {
  const bySite = new Map<string, T[]>();
  for (const item of items) {
    const key = siteKey(item);
    const members = bySite.get(key);
    if (members) members.push(item);
    else bySite.set(key, [item]);
  }
  const options = [...bySite].map(([key, members]): SiteOption<T> => ({
    key,
    name: commonSiteName(members),
    count: members.length,
    newest: members.reduce((latest, item) => (item.savedAt > latest.savedAt ? item : latest)),
  }));
  return options.sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** The chosen site if the items still include it, otherwise null (all sites). */
export function resolveSite(selected: string | null, options: SiteOption<SiteItem>[]): string | null {
  return selected !== null && options.some((option) => option.key === selected) ? selected : null;
}

/** The items of the chosen site; all of them when none is chosen. */
export function filterBySite<T extends SiteItem>(items: T[], selected: string | null): T[] {
  return selected === null ? items : items.filter((item) => siteKey(item) === selected);
}
