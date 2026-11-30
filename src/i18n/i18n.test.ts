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

  it('the empty state names the app from its display name', () => {
    expect(jaStrings.emptyShare).toContain(ja.CFBundleDisplayName);
    expect(enStrings.emptyShare).toContain(en.CFBundleDisplayName);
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

  it('the onboarding has three pages, a hint and a button, and names the app from its display name', () => {
    expect(jaStrings.onboarding.pages).toHaveLength(3);
    expect(enStrings.onboarding.pages).toHaveLength(3);
    expect(jaStrings.onboarding.pages[0]).toBe(`\u6c17\u306b\u306a\u3063\u305f\u3089\u3001\u5171\u6709\u30dc\u30bf\u30f3\u304b\u3089${ja.CFBundleDisplayName}\u3078\u3002`);
    expect(enStrings.onboarding.pages[0]).toBe(`Saw something? Tap Share, then ${en.CFBundleDisplayName}.`);
    expect(jaStrings.onboarding.start).toBe('\u306f\u3058\u3081\u308b');
    expect(enStrings.onboarding.start).toBe('Get Started');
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
