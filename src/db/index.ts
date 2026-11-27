import * as SQLite from 'expo-sqlite';

import { buildSearch, SCHEMA, UPSERT_ITEM, upsertParams, type NewItem } from './sql';

export type Item = {
  id: string;
  url: string;
  text: string;
  /** 取得できなかった値は空文字 */
  title: string;
  author: string;
  /** サムネイルの保存名（`thumbnails/` 内）。無ければ空文字 */
  thumbnail: string;
  status: 'pending' | 'ok' | 'failed';
  /** Unix ミリ秒 */
  savedAt: number;
};

let opened: Promise<SQLite.SQLiteDatabase> | null = null;

/** DB はアプリ専用の領域（既定の場所）に置く。App Group のコンテナには置かない。 */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  opened ??= (async () => {
    const db = await SQLite.openDatabaseAsync('mitakke.db');
    await db.execAsync(SCHEMA);
    return db;
  })();
  return opened;
}

/** 取り込みと手動追加の共通の登録。同じ正規化 URL は新しい項目を作らず更新する。 */
export async function saveItem(db: SQLite.SQLiteDatabase, item: NewItem): Promise<void> {
  await db.runAsync(UPSERT_ITEM, ...upsertParams(item));
}

/** 検索語が空なら全件。保存日時の新しい順。 */
export function searchItems(db: SQLite.SQLiteDatabase, query: string): Promise<Item[]> {
  const { sql, params } = buildSearch(query);
  return db.getAllAsync<Item>(sql, params);
}
