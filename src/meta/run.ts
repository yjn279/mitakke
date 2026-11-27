import type { SQLiteDatabase } from 'expo-sqlite';

import { metaParams, SELECT_PENDING, UPDATE_META } from '../db/sql';
import { createLimiter, withTimeout } from './async';
import { encodeNonAscii, thumbnailFileName } from './sources';
import { failedMeta, resolveMeta, type MetaIo, type MetaResult } from './resolve';
import { FETCH_TIMEOUT_MS, MAX_CONCURRENT_FETCHES } from './limits';
import { downloadThumbnail } from './thumbnails';

const limit = createLimiter(MAX_CONCURRENT_FETCHES);
/** 取得待ちに入れた項目。前面復帰などで同じ項目を二重に走らせない。 */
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
    // 打ち切りなど、取得の流れの外で起きた失敗。取得待ちのまま残さず failed にする。
    result = failedMeta(item.url, e);
  }
  if (result.status === 'failed') console.warn(`metadata fetch failed: ${item.url}: ${result.error}`);
  await db.runAsync(UPDATE_META, ...metaParams(item.id, result));
}

/**
 * 取得待ち（pending）の項目をすべて取得し、1件終わるごとに onUpdated を呼ぶ。
 * 検索の絞り込みとは無関係に、DB の取得待ちを見る。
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
