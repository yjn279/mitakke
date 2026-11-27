import * as SQLite from 'expo-sqlite';

import { INSERT_ITEM, SCHEMA, SELECT_ITEMS } from './sql';

export type Item = {
  id: string;
  url: string;
  text: string;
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

export async function insertItem(db: SQLite.SQLiteDatabase, item: Item): Promise<void> {
  await db.runAsync(INSERT_ITEM, item.id, item.url, item.text, item.savedAt);
}

export function listItems(db: SQLite.SQLiteDatabase): Promise<Item[]> {
  return db.getAllAsync<Item>(SELECT_ITEMS);
}
