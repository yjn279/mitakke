import type { SQLiteDatabase } from 'expo-sqlite';

import { metaParams, SELECT_PENDING, SELECT_RETRYABLE, UPDATE_META } from '../db/sql';
import { createLimiter, withTimeout } from './async';
import { readBody, type BodyKind } from './body';
import { fetchUrl, thumbnailFileName } from './sources';
import { resolveMeta, type MetaIo } from './resolve';
import { FETCH_TIMEOUT_MS, MAX_CONCURRENT_FETCHES } from './limits';
import { deleteThumbnail, downloadThumbnail } from './thumbnails';

const limit = createLimiter(MAX_CONCURRENT_FETCHES);
/** Items already queued. Keeps the same item from running twice, for example on returning to the foreground. */
const inProgress = new Set<string>();

function ioFor(id: string, signal: AbortSignal): MetaIo {
  return {
    async get(url: string, kind: BodyKind) {
      const response = await fetch(url, { signal });
      if (response.status < 200 || response.status >= 300) {
        // The body of an error response is never read. Failing to close it changes nothing.
        await response.body?.cancel().catch(() => undefined);
        return { status: response.status, text: '', url: response.url || url };
      }
      return { status: response.status, text: await readBody(response, kind), url: response.url || url };
    },
    saveThumbnail: (imageUrl) => downloadThumbnail(fetchUrl(imageUrl), thumbnailFileName(id, imageUrl), signal),
  };
}

async function process(db: SQLiteDatabase, item: { id: string; url: string }): Promise<void> {
  const result = await withTimeout(FETCH_TIMEOUT_MS, (signal) => resolveMeta(item.url, ioFor(item.id, signal), signal));
  if (result.error) console.warn(`metadata fetch ${result.status}: ${item.url}: ${result.error}`);
  try {
    const { changes } = await db.runAsync(UPDATE_META, ...metaParams(item.id, result));
    // The item was deleted while fetching: remove the thumbnail that was just saved.
    if (changes === 0 && result.thumbnail) deleteThumbnail(result.thumbnail);
  } catch (e) {
    if (result.thumbnail) deleteThumbnail(result.thumbnail);
    throw e;
  }
}

/**
 * Fetches the pending items (and, with `retry`, the ones that stopped on a network failure or timeout) and calls
 * onUpdated after each one. Looks at the DB, regardless of the current search.
 */
export async function fetchPending(db: SQLiteDatabase, onUpdated: () => void, retry: boolean): Promise<void> {
  const pending = await db.getAllAsync<{ id: string; url: string }>(retry ? SELECT_RETRYABLE : SELECT_PENDING);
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
