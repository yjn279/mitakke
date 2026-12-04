import type { SQLiteDatabase } from 'expo-sqlite';

import { domainOf, normalizeUrl, parseUrl } from '../lib/url';
import dataset from './dataset.json';
import { removeThumbnails, thumbName, writeThumbnails } from './thumbnails';

export const COUNTS = [10, 100, 1000, 10000] as const;

const INSERT = `
INSERT INTO items (id, url, normalized_url, text, platform, domain, title, author, thumbnail, status, saved_at, site)
VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, 'ok', ?, ?)
`;

type Row = { url: string; title: string; author: string; platform: string; site: string; savedAt: number; thumb: number | null };

/** Replaces the lab DB's items with the first `count` of the test data, in one transaction. */
export async function loadItems(db: SQLiteDatabase, count: number, onProgress: (done: number) => void): Promise<void> {
  const rows = (dataset as Row[]).slice(0, count);
  if (rows.length !== count) throw new Error(`The test data has ${rows.length} items, not ${count}`);
  writeThumbnails();
  await db.withExclusiveTransactionAsync(async (tx) => {
    await tx.runAsync('DELETE FROM items');
    const statement = await tx.prepareAsync(INSERT);
    try {
      for (const [i, row] of rows.entries()) {
        const parsed = parseUrl(row.url);
        if (!parsed) throw new Error(`Not a readable URL: ${row.url}`);
        await statement.executeAsync([
          `lab-${i}`,
          row.url,
          normalizeUrl(row.url),
          row.platform,
          domainOf(parsed.host),
          row.title,
          row.author,
          row.thumb === null ? '' : thumbName(row.thumb),
          row.savedAt,
          row.site,
        ]);
        if (i % 250 === 249) onProgress(i + 1);
      }
    } finally {
      await statement.finalizeAsync();
    }
  });
  onProgress(count);
}

/** Removes every item of `db` (must be the lab DB, never the real one) and the pictures the lab wrote. */
export async function clearItems(db: SQLiteDatabase): Promise<void> {
  await db.runAsync('DELETE FROM items');
  removeThumbnails();
}
