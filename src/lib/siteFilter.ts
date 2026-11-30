/** Filtering saved items by site (pure; no React Native / Expo). */

import type { Item } from '../db';
import { siteKeyOf, siteLabel } from './site';

/** What decides the site of an item */
type SiteItem = Pick<Item, 'site' | 'platform' | 'domain' | 'savedAt'>;

export type SiteOption<T extends SiteItem> = {
  /** The site name without case and surrounding spaces; two items are the same site when their keys match */
  key: string;
  /** The spelling of the newest item of the site */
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
  const bySite = new Map<string, SiteOption<T>>();
  for (const item of items) {
    const key = siteKey(item);
    const option = bySite.get(key);
    if (!option) {
      bySite.set(key, { key, name: siteLabel(item).trim(), count: 1, newest: item });
    } else {
      option.count += 1;
      if (item.savedAt > option.newest.savedAt) {
        option.newest = item;
        option.name = siteLabel(item).trim();
      }
    }
  }
  return [...bySite.values()].sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** The chosen site if the items still include it, otherwise null (all sites). */
export function resolveSite(selected: string | null, options: SiteOption<SiteItem>[]): string | null {
  return selected !== null && options.some((option) => option.key === selected) ? selected : null;
}

/** The items of the chosen site; all of them when none is chosen. */
export function filterBySite<T extends SiteItem>(items: T[], selected: string | null): T[] {
  return selected === null ? items : items.filter((item) => siteKey(item) === selected);
}
