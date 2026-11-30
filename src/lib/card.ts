import type { Item } from '../db';
import { strings } from '../i18n';
import { tilt } from '../theme';
import { formatSavedDate, type Lang } from './date';

/** Tilt in degrees of the card at this position in the list: the pattern repeats */
export function cardTilt(index: number): number {
  return tilt.card[index % tilt.card.length];
}

/** An item with a thumbnail is a photo sticker; one without (including one still waiting to be fetched) is a white memo */
export function cardKind(item: Pick<Item, 'thumbnail'>): 'photo' | 'memo' {
  return item.thumbnail !== '' ? 'photo' : 'memo';
}

/** The caption: the author, or the domain when there is none, then the saved date; `line` joins them */
export function cardCaption(
  item: Pick<Item, 'author' | 'domain' | 'savedAt'>,
  now: number,
  lang: Lang,
): { source: string; date: string; line: string } {
  const source = item.author !== '' ? item.author : item.domain;
  const date = formatSavedDate(item.savedAt, now, lang);
  // With no source, the date stands alone rather than after a dangling separator
  return { source, date, line: source !== '' ? `${source} \u00b7 ${date}` : date };
}

/** The line about a fetch that failed or is waiting to be retried; empty otherwise */
export function cardFetchNote(item: Pick<Item, 'status'>): string {
  return item.status === 'failed' ? strings.fetchFailed : item.status === 'retry' ? strings.fetchRetry : '';
}
