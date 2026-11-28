import type { Lang } from '../lib/date';

/** The first supported language in the device's preference order (as iOS picks the language of the share sheet). English if none. */
export function pickLang(locales: readonly { languageCode: string | null }[]): Lang {
  const first = locales.find((locale) => locale.languageCode === 'ja' || locale.languageCode === 'en');
  return first?.languageCode === 'ja' ? 'ja' : 'en';
}
