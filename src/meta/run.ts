import type { SQLiteDatabase } from 'expo-sqlite';

import { metaParams, SELECT_PENDING, UPDATE_META } from '../db/sql';
import { createLimiter, withTimeout } from './async';
import { encodeNonAscii, thumbnailFileName } from './sources';
import { failedMeta, resolveMeta, type MetaIo, type MetaResult } from './resolve';
import { FETCH_TIMEOUT_MS, MAX_CONCURRENT_FETCHES } from './limits';
import { deleteThumbnail, downloadThumbnail } from './thumbnails';

const limit = createLimiter(MAX_CONCURRENT_FETCHES);
/** Items already queued. Keeps the same item from running twice, for example on returning to the foreground. */
const inProgress = new Set<string>();

function ioFor(id: string, signal: AbortSignal): MetaIo {
  return {
    async get(url) {
      const response = await fetch(url, { signal });
      return { status: response.status, text: await response.text(), url: response.url || url };
    },
    saveThumbnail: (imageUrl) =>
      downloadThumbnail(encodeNonAscii(imageUrl), thumbnailFileName(id, imageUrl), signal),
  };
}

async function process(db: SQLiteDatabase, item: { id: string; url: string }): Promise<void> {
  let result: MetaResult;
  try {
    result = await withTimeout(FETCH_TIMEOUT_MS, (signal) => resolveMeta(item.url, ioFor(item.id, signal)));
  } catch (e) {
    // A failure outside the fetch flow, such as a timeout. Mark it failed instead of leaving it pending.
    result = failedMeta(item.url, e);
  }
  if (result.status === 'failed') console.warn(`metadata fetch failed: ${item.url}: ${result.error}`);
  const { changes } = await db.runAsync(UPDATE_META, ...metaParams(item.id, result));
  // The item was deleted while fetching: remove the thumbnail that was just saved.
  if (changes === 0 && result.thumbnail) deleteThumbnail(result.thumbnail);
}

/**
 * Fetches every pending item and calls onUpdated after each one.
 * Looks at the pending items in the DB, regardless of the current search.
 */
export async function fetchPending(db: SQLiteDatabase, onUpdated: () => void): Promise<void> {
  const pending = await db.getAllAsync<{ id: string; url: string }>(SELECT_PENDING);
  await Promise.all(
    pending
      .filter((item) => !inProgress.has(item.id))
      .map((item) => {
        inProgress.add(item.id);
        return limit(() => process(db, item))
          .then(onUpdated)
          .finally(() => inProgress.delete(item.id));
      }),
  );
}
