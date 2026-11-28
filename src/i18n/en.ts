import locale from '../../locales/en.json';
import type { ja } from './ja';

const name = locale.CFBundleDisplayName;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const en: typeof ja = {
  name,
  searchPlaceholder: 'Search, or paste a URL',
  save: 'Save',
  delete: 'Delete',
  noMatches: 'No matches',
  viewList: 'List',
  viewConnections: 'Connections',
  fetchFailed: "Couldn't load details",
  fetchRetry: "Will try loading details again later",
  emptyShare: `In any app, tap Share and choose ${name} to keep it here.`,
  emptyPaste: 'You can also paste a URL above to add it.',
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
    shareHeading: `Add ${name} to the share sheet`,
    steps: ['Tap Share in any app.', 'Tap More at the end of the row of apps.', `Tap Edit, then add ${name}.`],
    privacy: 'Privacy Policy',
    support: 'Support',
    version: 'Version',
  },
  appGroupUnavailable: "Can't access shared storage",
  importFailed: (reason) => `Couldn't import shared items (${reason})`,
  openFailed: (reason) => `Couldn't open (${reason})`,
  inboxError: {
    jsonSyntax: 'Not valid JSON',
    notObject: 'Not an object',
    idInvalid: 'id is not a lowercase UUID',
    urlMissing: 'url is missing',
    urlUnreadable: 'url is not a readable URL',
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
