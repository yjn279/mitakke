import locale from '../../locales/en.json';
import type { ja } from './ja';

const name = locale.CFBundleDisplayName;

export const en: typeof ja = {
  name,
  searchPlaceholder: 'Search, or paste a URL',
  save: 'Save',
  noMatches: 'No matches',
  fetchFailed: "Couldn't load details",
  appGroupUnavailable: "Can't access shared storage",
  importFailed: (reason) => `Couldn't import shared items (${reason})`,
  openFailed: (reason) => `Couldn't open (${reason})`,
};
