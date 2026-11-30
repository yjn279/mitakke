import app from '../../app.json';
import shareTarget from '../../targets/share/expo-target.config.json';
import en from '../../locales/en.json';
import ja from '../../locales/ja.json';
import { en as enStrings } from './en';
import { ja as jaStrings } from './ja';

describe('strings', () => {
  it('ja and en have the same inbox error and platform keys', () => {
    expect(Object.keys(enStrings.inboxError).sort()).toEqual(Object.keys(jaStrings.inboxError).sort());
    expect(Object.keys(enStrings.platform).sort()).toEqual(Object.keys(jaStrings.platform).sort());
  });

  it('the empty state texts match the plan', () => {
    expect(jaStrings.emptyTitle).toBe('\u898b\u305f\u3082\u306e\u3092\u3001\u3053\u3053\u306b\u8cbc\u3063\u3066\u3044\u3053\u3046');
    expect(enStrings.emptyTitle).toBe('Stick what you see here');
    expect(jaStrings.emptyFlow.join(' \u2192 ')).toBe(`\u5171\u6709 \u2192 ${ja.CFBundleDisplayName}`);
    expect(enStrings.emptyFlow.join(' \u2192 ')).toBe(`Share \u2192 ${en.CFBundleDisplayName}`);
    expect(jaStrings.emptyPaste).toBe('\u30ea\u30f3\u30af\u3092\u4e0a\u306e\u6b04\u306b\u8cbc\u3063\u3066\u3082\u8ffd\u52a0\u3067\u304d\u307e\u3059');
    expect(enStrings.emptyPaste).toBe('You can also paste a link above');
  });

  it('ja and en have the same keys', () => {
    expect(Object.keys(enStrings).sort()).toEqual(Object.keys(jaStrings).sort());
  });

  it('ja and en have the same kinds of text (string / function)', () => {
    for (const key of Object.keys(jaStrings) as (keyof typeof jaStrings)[]) {
      expect(typeof enStrings[key]).toBe(typeof jaStrings[key]);
    }
  });

  it('the display name comes from locales/', () => {
    expect(jaStrings.name).toBe(ja.CFBundleDisplayName);
    expect(enStrings.name).toBe(en.CFBundleDisplayName);
  });

  it('the name in app.json equals the display name in locales/en.json', () => {
    expect(app.expo.name).toBe(en.CFBundleDisplayName);
  });

  it('the share extension takes its display name from locales/ only', () => {
    expect(shareTarget).not.toHaveProperty('displayName');
  });

  it('locales in app.json point to the ja and en files in locales/', () => {
    expect(app.expo.locales).toEqual({ ja: './locales/ja.json', en: './locales/en.json' });
  });

  it('the tutorial texts match the plan', () => {
    expect(jaStrings.tutorial).toEqual({
      introTitle: '\u3069\u306e\u30a2\u30d7\u30ea\u304b\u3089\u3067\u3082\u300c\u5171\u6709\u300d\u3067\u3053\u3053\u306b\u8cbc\u308c\u307e\u3059',
      introNote: '\u6700\u521d\u306b1\u56de\u3060\u3051\u8a2d\u5b9a\uff08\u7d0430\u79d2\uff09',
      start: '\u59cb\u3081\u308b',
      later: '\u3042\u3068\u3067',
      setup: [
        '\u30a2\u30d7\u30ea\u306e\u5217\u306e\u53f3\u306f\u3057\u3001\u300c\u305d\u306e\u4ed6\u300d\u3092\u30bf\u30c3\u30d7',
        '\u53f3\u4e0a\u306e\u300c\u7de8\u96c6\u300d\u3092\u30bf\u30c3\u30d7',
        `${ja.CFBundleDisplayName}\u306e\uff0b\u3092\u30bf\u30c3\u30d7\u3057\u3066\u3001\u53f3\u4e0a\u306e \u2713 \u3067\u5b8c\u4e86`,
      ],
      next: '\u6b21\u3078',
      skip: '\u3068\u3070\u3059',
      mock: { apps: '\u30a2\u30d7\u30ea', more: '\u305d\u306e\u4ed6', edit: '\u7de8\u96c6' },
      sampleTag: '\u898b\u672c',
      tryTag: '\u672c\u756a',
      tryFlow: `\u5171\u6709 \u2192 ${ja.CFBundleDisplayName}`,
      tryTitle: '\u30ea\u30f3\u30af\u3092\u5171\u6709\u3057\u3066\u3001\u5b9f\u969b\u306b1\u56de\u8cbc\u3063\u3066\u307f\u3088\u3046',
      tryButton: '\u5171\u6709\u3057\u3066\u307f\u308b',
      doneTitle: '\u3067\u304d\u305f\uff01',
      doneNote: '\u3053\u308c\u304b\u3089\u306f\u3001\u6c17\u306b\u306a\u3063\u305f\u3089\u300c\u5171\u6709\u300d\u3067\u30da\u30bf\u30c3\u3068\u3002',
      home: '\u30db\u30fc\u30e0\u3078',
    });
    expect(enStrings.tutorial).toEqual({
      introTitle: 'From any app, tap Share to stick it here',
      introNote: 'One-time setup (about 30 sec)',
      start: 'Start',
      later: 'Later',
      setup: [
        'At the right end of the row of apps, tap More',
        'Tap Edit at the top right',
        `Tap + next to ${en.CFBundleDisplayName}, then \u2713 at the top right`,
      ],
      next: 'Next',
      skip: 'Skip',
      mock: { apps: 'Apps', more: 'More', edit: 'Edit' },
      sampleTag: 'Sample',
      tryTag: 'Try it',
      tryFlow: `Share \u2192 ${en.CFBundleDisplayName}`,
      tryTitle: 'Share a link and stick it once',
      tryButton: 'Share it',
      doneTitle: 'Done!',
      doneNote: 'From now on, just tap Share whenever something catches your eye.',
      home: 'Go to Home',
    });
  });

  it('the search count and the clear button have their texts', () => {
    expect(jaStrings.searchCount(1)).toBe('1\u4ef6');
    expect(jaStrings.searchCount(3)).toBe('3\u4ef6');
    expect(enStrings.searchCount(1)).toBe('1 result');
    expect(enStrings.searchCount(0)).toBe('0 results');
    expect(enStrings.searchCount(3)).toBe('3 results');
    expect(jaStrings.clear).toBe('\u5165\u529b\u3092\u6d88\u3059');
    expect(enStrings.clear).toBe('Clear');
    expect(jaStrings.noMatches).toBe('\u898b\u3064\u304b\u308a\u307e\u305b\u3093\u3067\u3057\u305f');
    expect(enStrings.noMatches).toBe('No matches');
  });

  it('the entrances to the tutorial have their texts', () => {
    expect(jaStrings.emptyHowTo).toBe('\u3084\u308a\u65b9\u3092\u898b\u308b\uff08\u7d0430\u79d2\uff09');
    expect(enStrings.emptyHowTo).toBe('See how (30 sec)');
    expect(jaStrings.about.replay).toBe('\u3082\u3046\u4e00\u5ea6\u3084\u308a\u65b9\u3092\u898b\u308b');
    expect(enStrings.about.replay).toBe('See how again');
  });

  it('the home header and the search field use the plain wording', () => {
    expect(jaStrings.viewCards).toBe('\u30ab\u30fc\u30c9');
    expect(jaStrings.viewConnections).toBe('\u3064\u306a\u304c\u308a');
    expect(enStrings.viewCards).toBe('Cards');
    expect(enStrings.viewConnections).toBe('Connections');
    expect(jaStrings.searchPlaceholder).toBe('\u691c\u7d22\u3001\u307e\u305f\u306f\u30ea\u30f3\u30af\u3092\u8cbc\u308a\u4ed8\u3051');
    expect(enStrings.searchPlaceholder).toBe('Search, or paste a link');
  });

  it('no string says URL, share sheet or list', () => {
    const values = (o: unknown): string[] =>
      typeof o === 'string' ? [o] : typeof o === 'object' && o !== null ? Object.values(o).flatMap(values) : [];
    const ja = values(jaStrings).join('\n');
    const en = values(enStrings).join('\n');
    for (const word of ['URL', '\u5171\u6709\u30b7\u30fc\u30c8', '\u4e00\u89a7']) expect(ja).not.toContain(word);
    for (const word of ['URL', 'share sheet', 'List']) expect(en).not.toContain(word);
  });

  it('the about sheet has three steps in both languages, and names the app', () => {
    expect(jaStrings.about.steps).toHaveLength(3);
    expect(enStrings.about.steps).toHaveLength(3);
    expect(jaStrings.about.steps[2]).toContain(ja.CFBundleDisplayName);
    expect(enStrings.about.steps[2]).toContain(en.CFBundleDisplayName);
    expect(enStrings.about.shareHeading).toBe(`To show ${en.CFBundleDisplayName} in Share`);
    expect(enStrings.about.title).toBe('About');
    expect(jaStrings.about.title).toBe('\u60c5\u5831');
  });

  it('every text has its placeholders filled in', () => {
    const texts = (o: unknown): string[] =>
      typeof o === 'string' ? [o] : typeof o === 'object' && o !== null ? Object.values(o).flatMap(texts) : [];
    for (const text of [...texts(jaStrings), ...texts(enStrings)]) expect(text).not.toContain('${');
    expect(jaStrings.about.shareHeading).toBe(`\u300c\u5171\u6709\u300d\u306b${ja.CFBundleDisplayName}\u3092\u51fa\u3059\u306b\u306f`);
  });
});
