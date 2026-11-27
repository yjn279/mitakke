import * as SQLite from 'expo-sqlite';

import type { Platform } from '../lib/url';
import { deleteThumbnail } from '../meta/thumbnails';
import { buildSearch, DELETE_ITEM, SCHEMA, UPSERT_ITEM, upsertParams, type NewItem } from './sql';

export type Item = {
  id: string;
  url: string;
  text: string;
  platform: Platform;
  domain: string;
  /** Values that could not be fetched are empty strings */
  title: string;
  author: string;
  /** Saved thumbnail name (inside `thumbnails/`), or empty */
  thumbnail: string;
  status: 'pending' | 'ok' | 'failed' | 'retry';
  /** Unix milliseconds */
  savedAt: number;
};

let opened: Promise<SQLite.SQLiteDatabase> | null = null;

/** The DB lives in the app's own area (default location), never in the App Group container. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  opened ??= (async () => {
    const db = await SQLite.openDatabaseAsync('mitakke.db');
    await db.execAsync(SCHEMA);
    return db;
  })();
  return opened;
}

/** Registration shared by import and manual add. The same normalized URL updates instead of creating. */
export async function saveItem(db: SQLite.SQLiteDatabase, item: NewItem): Promise<void> {
  await db.runAsync(UPSERT_ITEM, ...upsertParams(item));
}

/** All items if the query is empty. Newest first. */
export function searchItems(db: SQLite.SQLiteDatabase, query: string): Promise<Item[]> {
  const { sql, params } = buildSearch(query);
  return db.getAllAsync<Item>(sql, params);
}

/** Deletes an item together with its thumbnail file. The search index goes with the row. */
export async function deleteItem(db: SQLite.SQLiteDatabase, id: string): Promise<void> {
  const [deleted] = await db.getAllAsync<{ thumbnail: string }>(DELETE_ITEM, [id]);
  if (deleted?.thumbnail) deleteThumbnail(deleted.thumbnail);
}
