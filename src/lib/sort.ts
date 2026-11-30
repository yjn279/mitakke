/** The order of the cards (pure; no React Native / Expo). */

import type { Item } from '../db';
import { displayTitle } from './title';

export const SORT_ORDERS = ['newest', 'oldest', 'title'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

type Sortable = Pick<Item, 'title' | 'text' | 'domain' | 'savedAt'>;

/**
 * A sorted copy of the items. Newest and oldest go by saved time; title goes by the shown title, ignoring case,
 * in the order of the given language. Equal items stay in the order they came in, except that equal titles are newest first.
 */
export function sortItems<T extends Sortable>(items: T[], order: SortOrder, locale: string): T[] {
  const collator = new Intl.Collator(locale, { sensitivity: 'accent' });
  const byNewest = (a: T, b: T) => b.savedAt - a.savedAt;
  const compare =
    order === 'newest'
      ? byNewest
      : order === 'oldest'
        ? (a: T, b: T) => a.savedAt - b.savedAt
        : (a: T, b: T) => collator.compare(displayTitle(a), displayTitle(b)) || byNewest(a, b);
  return [...items].sort(compare);
}
