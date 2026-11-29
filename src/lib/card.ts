import type { Item } from '../db';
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

/** The caption: the author, or the domain when there is none, then the saved date */
export function cardCaption(
  item: Pick<Item, 'author' | 'domain' | 'savedAt'>,
  now: number,
  lang: Lang,
): { source: string; date: string } {
  return {
    source: item.author !== '' ? item.author : item.domain,
    date: formatSavedDate(item.savedAt, now, lang),
  };
}
