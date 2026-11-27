import { pickLang } from './lang';

const locales = (...codes: (string | null)[]) => codes.map((languageCode) => ({ languageCode }));

describe('pickLang', () => {
  it('takes the first supported language in the preference order', () => {
    expect(pickLang(locales('fr', 'ja', 'en'))).toBe('ja');
    expect(pickLang(locales('fr', 'en', 'ja'))).toBe('en');
    expect(pickLang(locales('ja', 'en'))).toBe('ja');
    expect(pickLang(locales('en', 'ja'))).toBe('en');
  });
  it('is English when no supported language is listed', () => {
    expect(pickLang(locales('fr', 'de'))).toBe('en');
    expect(pickLang([])).toBe('en');
    expect(pickLang(locales(null))).toBe('en');
  });
});
