import type { Lang } from './date';

/** Public pages, one pair per language. */
const PAGES = {
  ja: {
    privacy: 'https://yjn279.github.io/mitakke/privacy/',
    support: 'https://yjn279.github.io/mitakke/support/',
  },
  en: {
    privacy: 'https://yjn279.github.io/mitakke/en/privacy/',
    support: 'https://yjn279.github.io/mitakke/en/support/',
  },
} as const;

export function pagesFor(lang: Lang): { privacy: string; support: string } {
  return PAGES[lang];
}
