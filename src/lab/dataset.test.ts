import { domainOf, normalizeUrl, parseUrl, platformOf, type Platform } from '../lib/url';
import dataset from './dataset.json';

type LabItem = {
  url: string;
  title: string;
  author: string;
  platform: Platform;
  domain: string;
  site: string;
  savedAt: number;
  thumb: number | null;
};

const items = dataset as LabItem[];
const share = (list: LabItem[], test: (item: LabItem) => boolean) => (100 * list.filter(test).length) / list.length;
const isWiki = (item: LabItem, lang: 'ja' | 'en') => item.domain === `${lang}.wikipedia.org`;
const MONTH_MS = 30.44 * 86400000;

describe('試験データ', () => {
  test('10,000 件で、全ての url が解釈でき、正規化後に重複しない', () => {
    expect(items).toHaveLength(10000);
    for (const item of items) {
      const parsed = parseUrl(item.url);
      expect(parsed).not.toBeNull();
      expect(platformOf(parsed!.host)).toBe(item.platform);
      expect(domainOf(parsed!.host)).toBe(item.domain);
      expect(item.title).not.toBe('');
      expect(item.site).not.toBe('');
    }
    expect(new Set(items.map((item) => normalizeUrl(item.url))).size).toBe(10000);
  });

  test('プラットフォームと Wikipedia の割合が目標の ±3 ポイント以内', () => {
    const near = (actual: number, target: number) => expect(Math.abs(actual - target)).toBeLessThanOrEqual(3);
    near(share(items, (i) => i.platform === 'youtube'), 24);
    near(share(items, (i) => i.platform === 'x'), 18);
    near(share(items, (i) => i.platform === 'instagram'), 8);
    near(share(items, (i) => i.platform === 'tiktok'), 6);
    near(share(items, (i) => i.platform === 'web'), 44);
    near(share(items, (i) => isWiki(i, 'ja')), 8);
    near(share(items, (i) => isWiki(i, 'en')), 6);
    // Wikipedia 以外の Web（ニュース・ブログ・ドキュメント）は 30%
    near(share(items, (i) => i.platform === 'web' && !isWiki(i, 'ja') && !isWiki(i, 'en')), 30);
  });

  test('発信者は Zipf: 上位 1% が発信者付きの 25% 以上、1 件だけの発信者が過半', () => {
    const authored = items.filter((item) => item.author !== '');
    const counts = new Map<string, number>();
    for (const item of authored) counts.set(item.author, (counts.get(item.author) ?? 0) + 1);
    const sorted = [...counts.values()].sort((a, b) => b - a);
    const top = sorted.slice(0, Math.ceil(sorted.length / 100)).reduce((a, b) => a + b, 0);
    expect(top / authored.length).toBeGreaterThanOrEqual(0.25);
    expect(sorted.filter((count) => count === 1).length / sorted.length).toBeGreaterThan(0.5);
  });

  test('サムネイルは約 65% で、番号は 0〜47、プラットフォームごとに差がある', () => {
    for (const item of items) {
      if (item.thumb !== null) {
        expect(Number.isInteger(item.thumb)).toBe(true);
        expect(item.thumb).toBeGreaterThanOrEqual(0);
        expect(item.thumb).toBeLessThanOrEqual(47);
      }
    }
    const withThumb = (i: LabItem) => i.thumb !== null;
    const overall = share(items, withThumb);
    expect(overall).toBeGreaterThanOrEqual(62);
    expect(overall).toBeLessThanOrEqual(68);
    const of = (platform: Platform) => share(items.filter((i) => i.platform === platform), withThumb);
    expect(of('youtube')).toBeGreaterThan(85);
    expect(of('tiktok')).toBeGreaterThan(85);
    expect(of('x')).toBeLessThan(55);
    expect(of('x')).toBeGreaterThan(30);
  });

  test('先頭 10 / 100 / 1,000 件は入れ子で、どの先頭でも全体と近い構成になる', () => {
    expect(new Set(items.slice(0, 10).map((i) => i.platform)).size).toBeGreaterThanOrEqual(3);
    for (const [n, tolerance] of [[100, 5], [1000, 3]] as const) {
      const head = items.slice(0, n);
      for (const platform of ['youtube', 'x', 'instagram', 'tiktok', 'web'] as const) {
        const whole = share(items, (i) => i.platform === platform);
        expect(Math.abs(share(head, (i) => i.platform === platform) - whole)).toBeLessThanOrEqual(tolerance);
      }
      expect(Math.abs(share(head, (i) => i.thumb !== null) - share(items, (i) => i.thumb !== null))).toBeLessThanOrEqual(tolerance + 2);
    }
    const dates = items.slice(0, 1000).map((i) => i.savedAt);
    expect((Math.max(...dates) - Math.min(...dates)) / MONTH_MS).toBeGreaterThan(22);
  });

  test('保存日は 24 か月（±1）に、週ごとの山を持って散らばる', () => {
    const dates = items.map((i) => i.savedAt);
    const min = Math.min(...dates);
    const span = (Math.max(...dates) - min) / MONTH_MS;
    expect(span).toBeGreaterThanOrEqual(23);
    expect(span).toBeLessThanOrEqual(25);
    const weeks = new Map<number, number>();
    for (const date of dates) {
      const week = Math.floor((date - min) / (7 * 86400000));
      weeks.set(week, (weeks.get(week) ?? 0) + 1);
    }
    const counts = [...weeks.values()];
    const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
    const deviation = Math.sqrt(counts.reduce((a, b) => a + (b - mean) ** 2, 0) / counts.length);
    expect(counts.length).toBeGreaterThanOrEqual(100);
    expect(deviation / mean).toBeGreaterThan(0.3);
  });

  test('題名は日英が混在し、長さもばらつく', () => {
    const japanese = share(items, (i) => /[぀-ヿ一-鿿]/.test(i.title));
    expect(japanese).toBeGreaterThan(25);
    expect(japanese).toBeLessThan(75);
    const lengths = items.map((i) => [...i.title].length);
    expect(Math.min(...lengths)).toBeLessThanOrEqual(15);
    expect(Math.max(...lengths)).toBeGreaterThanOrEqual(80);
  });
});
