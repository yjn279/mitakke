import app from '../../app.json';
import en from '../../locales/en.json';
import ja from '../../locales/ja.json';
import { en as enStrings } from './en';
import { ja as jaStrings } from './ja';

describe('strings', () => {
  it('ja と en のキーが一致する', () => {
    expect(Object.keys(enStrings).sort()).toEqual(Object.keys(jaStrings).sort());
  });

  it('文言の種類（文字列 / 関数）が一致する', () => {
    for (const key of Object.keys(jaStrings) as (keyof typeof jaStrings)[]) {
      expect(typeof enStrings[key]).toBe(typeof jaStrings[key]);
    }
  });

  it('表示名は locales/ の表示名から作られる', () => {
    expect(jaStrings.name).toBe(ja.CFBundleDisplayName);
    expect(enStrings.name).toBe(en.CFBundleDisplayName);
  });

  it('app.json の name は locales/en.json の表示名と同じ', () => {
    expect(app.expo.name).toBe(en.CFBundleDisplayName);
  });

  it('app.json の locales は ja と en の locales/ を指す', () => {
    expect(app.expo.locales).toEqual({ ja: './locales/ja.json', en: './locales/en.json' });
  });
});
