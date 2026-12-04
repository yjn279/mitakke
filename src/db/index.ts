import * as SQLite from 'expo-sqlite';

import type { Platform } from '../lib/url';
import { deleteThumbnail } from '../meta/thumbnails';
import {
  ADD_SITE_COLUMN,
  buildSearch,
  DELETE_ITEM,
  SCHEMA,
  TABLE_INFO,
  UPSERT_ITEM,
  upsertParams,
  type NewItem,
} from './sql';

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
  /** Site name decided when the fetch result was saved, or empty (use `siteLabel`) */
  site: string;
  status: 'pending' | 'ok' | 'failed' | 'retry';
  /** Unix milliseconds */
  savedAt: number;
};

/** Creates the tables and brings an existing DB up to date. Errors are not swallowed. */
export async function prepareDb(db: Pick<SQLite.SQLiteDatabase, 'execAsync' | 'getAllAsync'>): Promise<void> {
  await db.execAsync(SCHEMA);
  const columns = await db.getAllAsync<{ name: string }>(TABLE_INFO);
  if (!columns.some((column) => column.name === 'site')) await db.execAsync(ADD_SITE_COLUMN);
}

let opened: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * The DB file to open: the real one, or the internal (lab) build's own file. The condition is written inline so that
 * the lab file name is not in the app that goes to the store (see `src/labGate.ts`).
 */
export function databaseName(): string {
  // A static import would put the lab file name into the store build.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  if (process.env.EXPO_PUBLIC_GRAPH_LAB === '1') return (require('../lab/name') as typeof import('../lab/name')).LAB_DB_NAME;
  return 'mitakke.db';
}

/** The DB lives in the app's own area (default location), never in the App Group container. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  opened ??= (async () => {
    const db = await SQLite.openDatabaseAsync(databaseName());
    await prepareDb(db);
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
