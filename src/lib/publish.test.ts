import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { pagesFor } from './links';

const root = join(__dirname, '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

const store = JSON.parse(read('store.config.json'));
const info = store.apple.info as Record<string, Record<string, unknown>>;

describe('store.config.json', () => {
  it('has the two locales and the planned categories', () => {
    expect(Object.keys(info).sort()).toEqual(['en-US', 'ja']);
    expect(store.apple.categories).toEqual(['PRODUCTIVITY', 'UTILITIES']);
    expect(store.apple.copyright).toBe('2026 yjn279');
    expect(store.apple.release.automaticRelease).toBe(true);
  });

  it.each(Object.keys(info))('%s fits the App Store limits', (locale) => {
    const entry = info[locale] as { title: string; subtitle: string; promoText: string; keywords: string[]; description: string };
    expect([...entry.title].length).toBeLessThanOrEqual(30);
    expect([...entry.subtitle].length).toBeLessThanOrEqual(30);
    expect([...entry.promoText].length).toBeLessThanOrEqual(170);
    expect([...entry.description].length).toBeLessThanOrEqual(4000);
    expect(Buffer.byteLength(entry.keywords.join(','))).toBeLessThanOrEqual(100);
  });

  it('points to the public pages the app links to', () => {
    expect(info.ja.privacyPolicyUrl).toBe(pagesFor('ja').privacy);
    expect(info.ja.supportUrl).toBe(pagesFor('ja').support);
    expect(info['en-US'].privacyPolicyUrl).toBe(pagesFor('en').privacy);
    expect(info['en-US'].supportUrl).toBe(pagesFor('en').support);
  });

  it('uses the planned names, tagline and keywords', () => {
    expect(info.ja.title).toBe('\u306e\u308a\u3057\u308d - \u8a18\u61b6\u304c\u3001\u3064\u306a\u304c\u308b');
    expect(info['en-US'].title).toBe('Norishiro');
    expect(info['en-US'].subtitle).toBe('Your memories, connected.');
    expect(info.ja.keywords).toContain('\u30d6\u30c3\u30af\u30de\u30fc\u30af');
    expect(info['en-US'].keywords).toContain('bookmark');
  });

  it.each(Object.keys(info))('%s keywords do not repeat words of the name or subtitle', (locale) => {
    const entry = info[locale] as { title: string; subtitle: string; keywords: string[] };
    const text = `${entry.title} ${entry.subtitle}`.toLowerCase();
    for (const word of entry.keywords.flatMap((k) => k.toLowerCase().split(' '))) {
      expect(text).not.toContain(word);
    }
  });

  it('holds no reviewer contact details', () => {
    expect(store.apple.review).toBeUndefined();
  });
});

describe('public pages', () => {
  const pages = [
    { path: 'docs/privacy/index.html', lang: 'ja', url: pagesFor('ja').privacy, other: '../en/privacy/', sibling: '../support/' },
    { path: 'docs/support/index.html', lang: 'ja', url: pagesFor('ja').support, other: '../en/support/', sibling: '../privacy/' },
    { path: 'docs/en/privacy/index.html', lang: 'en', url: pagesFor('en').privacy, other: '../../privacy/', sibling: '../support/' },
    { path: 'docs/en/support/index.html', lang: 'en', url: pagesFor('en').support, other: '../../support/', sibling: '../privacy/' },
  ];

  it.each(pages)('$path has its language and links to its counterparts', ({ path, lang, url, other, sibling }) => {
    const html = read(path);
    expect(html).toContain(`<html lang="${lang}">`);
    expect(html).toContain('name="viewport"');
    expect(html).toContain(`href="${sibling}"`);
    expect(html).toContain(`href="${other}"`);
    expect(html).toContain('https://github.com/yjn279/mitakke/issues');
    expect(html).toContain('yjn279');
    // The published URL maps to the file path under docs/.
    expect(path).toBe(`docs${new URL(url).pathname.replace('/mitakke', '')}index.html`);
  });

  it.each(pages)('$path uses the current name only', ({ path }) => {
    const text = read(path).replaceAll('https://github.com/yjn279/mitakke/issues', '');
    expect(text).not.toMatch(/mitakke|\u30df\u30bf\u30c3\u30b1/i);
  });

  it('has .nojekyll', () => {
    expect(() => readFileSync(join(root, 'docs/.nojekyll'))).not.toThrow();
  });
});
