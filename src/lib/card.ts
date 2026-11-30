import type { Item } from '../db';
import { strings } from '../i18n';
import { tilt } from '../theme';
import { formatSavedDate, type Lang } from './date';

/** Tilt in degrees of the card at this position in the list: the pattern repeats */
export function cardTilt(index: number): number {
  return tilt.card[index % tilt.card.length];
}

export type CardLook = { kind: 'photo'; ratio: number } | { kind: 'memo' };

/**
 * An item whose thumbnail has a readable size is a photo sticker (with that width / height ratio).
 * Anything else is a white memo: an item without a thumbnail (including one still waiting to be fetched), or one whose photo cannot be read.
 */
export function cardLook(item: Pick<Item, 'thumbnail'>, ratio: number | null): CardLook {
  return item.thumbnail !== '' && ratio !== null ? { kind: 'photo', ratio } : { kind: 'memo' };
}

/**
 * The caption: the author, or the domain when there is none, and the saved date.
 * They are drawn apart so that a long source is cut short and the date always stays whole.
 */
export function cardCaption(
  item: Pick<Item, 'author' | 'domain' | 'savedAt'>,
  now: number,
  lang: Lang,
): { source: string; date: string } {
  return { source: item.author !== '' ? item.author : item.domain, date: formatSavedDate(item.savedAt, now, lang) };
}

/** The line about a fetch that failed or is waiting to be retried; empty otherwise */
export function cardFetchNote(item: Pick<Item, 'status'>): string {
  return item.status === 'failed' ? strings.fetchFailed : item.status === 'retry' ? strings.fetchRetry : '';
}
