import app from '../../app.json';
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

  it('locales in app.json point to the ja and en files in locales/', () => {
    expect(app.expo.locales).toEqual({ ja: './locales/ja.json', en: './locales/en.json' });
  });
});
