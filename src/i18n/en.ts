import locale from '../../locales/en.json';
import type { ja } from './ja';

const name = locale.CFBundleDisplayName;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const en: typeof ja = {
  name,
  searchPlaceholder: 'Search, or paste a link',
  save: 'Save',
  delete: 'Delete',
  cancel: 'Cancel',
  siteAll: 'All',
  siteFilterLabel: 'Filter by site',
  sortLabel: 'Sort',
  sortNewest: 'Newest first',
  sortOldest: 'Oldest first',
  sortTitle: 'By title',
  noMatches: 'No matches',
  viewCards: 'Cards',
  viewConnections: 'Connections',
  fetchFailed: "Couldn't load details",
  fetchRetry: "Will try loading details again later",
  emptyShare: `In any app, tap Share and choose ${name} to keep it here.`,
  emptyPaste: 'You can also paste a link above',
  onboarding: {
    pages: [
      `Saw something? Tap Share, then ${name}.`,
      'Search everything you saved, from every app, in one place.',
      'Tap any item to go back to the original.',
    ],
    shareHint: "Don't see it? Tap More at the end of the row of apps.",
    start: 'Get Started',
  },
  close: 'Close',
  about: {
    title: 'About',
    shareHeading: `To show ${name} in Share`,
    steps: ['Tap Share in any app', 'Tap More at the right end of the row of apps', `Tap Edit, then + next to ${name}`],
    privacy: 'Privacy Policy',
    support: 'Support',
    version: 'Version',
  },
  appGroupUnavailable: "Can't access shared storage",
  importFailed: (reason) => `Couldn't import shared items (${reason})`,
  openFailed: "Couldn't open",
  inboxError: {
    jsonSyntax: 'Not valid JSON',
    notObject: 'Not an object',
    idInvalid: 'id is not a lowercase UUID',
    urlMissing: 'url is missing',
    urlUnreadable: 'url is not a readable link',
    urlNotHttp: 'url is not http or https',
    urlNoHost: 'url has no host',
    textInvalid: 'text is neither a string nor null',
    savedAtFormat: 'savedAt is not ISO 8601 (UTC)',
    savedAtUnreadable: 'savedAt is not a readable date',
  },
  platform: { youtube: 'YouTube', x: 'X', tiktok: 'TikTok', instagram: 'Instagram', web: 'Web' },
  date: (year, month, day, withYear) => `${MONTHS[month - 1]} ${day}${withYear ? `, ${year}` : ''}`,
  joinLabel: (parts) => parts.join(', '),
};
