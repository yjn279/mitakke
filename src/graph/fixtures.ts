/** Test fixtures: items shaped the way the app stores them. */
import { authorFromUrl } from '../meta/sources';
import dataset from '../lab/dataset.json';
import { domainOf, parseUrl, platformOf, type Platform } from '../lib/url';
import type { GraphItem } from './build';

export function itemFromUrl(id: string, url: string, author?: string): GraphItem {
  const host = parseUrl(url)!.host;
  return { id, platform: platformOf(host), domain: domainOf(host), author: author ?? authorFromUrl(url) ?? '', site: '', savedAt: 0 };
}

/** `count` items with the same distribution as the P8 seed script: 12 users, 16 hosts. */
export function seedItems(count: number): GraphItem[] {
  const users = Array.from({ length: 12 }, (_, i) => `sample_user_${i + 1}`);
  const hosts = Array.from({ length: 16 }, (_, i) => `site${i + 1}.example.com`);
  const pick = <T,>(list: T[], i: number) => list[i % list.length];
  const id11 = (i: number) => (i.toString(36) + 'abcdefghijk').slice(0, 11);
  return Array.from({ length: count }, (_, i) => {
    const k = i % 10;
    const url =
      k < 3
        ? `https://www.youtube.com/watch?v=${id11(i)}`
        : k < 5
          ? `https://x.com/${pick(users, i)}/status/${1800000000000000000n + BigInt(i)}`
          : k < 7
            ? `https://www.tiktok.com/@${pick(users, i * 7)}/video/${7300000000000000000n + BigInt(i)}`
            : k < 8
              ? `https://www.instagram.com/p/${id11(i * 3)}/`
              : `https://${pick(hosts, i * 5)}/articles/${i}`;
    return itemFromUrl(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, url);
  });
}

/** The first `count` items of the lab's test data (10,000 saved items), as the graph sees them */
export function labItems(count: number): GraphItem[] {
  if (count > dataset.length) throw new Error(`The test data has ${dataset.length} items, not ${count}`);
  return dataset.slice(0, count).map((row, i) => ({
    id: `lab-${i}`,
    platform: row.platform as Platform,
    domain: domainOf(parseUrl(row.url)!.host),
    author: row.author,
    site: row.site,
    savedAt: row.savedAt,
  }));
}
