import { en } from '../i18n/en';
import { ja } from '../i18n/ja';

export type Lang = 'ja' | 'en';

/** Month and day for this year, with the year otherwise. The device's current time `now` is passed by the caller. */
export function formatSavedDate(savedAt: number, now: number, lang: Lang): string {
  const date = new Date(savedAt);
  const year = date.getFullYear();
  const withYear = year !== new Date(now).getFullYear();
  return (lang === 'ja' ? ja : en).date(year, date.getMonth() + 1, date.getDate(), withYear);
}
