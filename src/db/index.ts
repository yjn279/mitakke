import * as SQLite from 'expo-sqlite';

import type { TaggedItem } from '../interest/circles';
import type { Platform } from '../lib/url';
import { deleteThumbnail } from '../meta/thumbnails';
import { tagProgress, type TagCount, type TagProgress } from '../tagging/progress';
import {
  addColumn,
  buildSearch,
  DELETE_ITEM,
  ITEM_COLUMNS,
  materialParams,
  SCHEMA,
  TABLE_INFO,
  tagParams,
  UPDATE_MATERIALS,
  MAX_TAG_FAILURES,
  RECORD_TAG_FAILURE,
  RESET_OLD_TAGS,
  SELECT_TAG_COUNTS,
  SELECT_TAGGED,
  SELECT_UNTAGGED,
  UPDATE_TAGS,
  UPSERT_ITEM,
  upsertParams,
  type NewItem,
  type TagStatus,
  type Tags,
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

/**
 * Creates the tables and brings an existing DB up to date by adding each missing column of `ITEM_COLUMNS` (existing
 * rows keep their data; items start untagged). A column that exists with another type is an unexpected schema and
 * raises. Errors are not swallowed; a run that stopped halfway is finished by the next one.
 */
export async function prepareDb(db: Pick<SQLite.SQLiteDatabase, 'execAsync' | 'getAllAsync'>): Promise<void> {
  await db.execAsync(SCHEMA);
  const existing = await db.getAllAsync<{ name: string; type: string }>(TABLE_INFO);
  for (const column of ITEM_COLUMNS) {
    const found = existing.find((candidate) => candidate.name === column.name);
    if (!found) await db.execAsync(addColumn(column));
    else if (found.type.toUpperCase() !== column.type) {
      throw new Error(`items.${column.name} is ${found.type}, expected ${column.type}`);
    }
  }
}

const opened = new Map<string, Promise<SQLite.SQLiteDatabase>>();
let testDataActive = false;

/**
 * The DB file to open: the real one, or, in the internal (lab) build while test data is active, the lab build's own
 * file. The condition is written inline so that the lab file name is not in the app that goes to the store (see
 * `src/labGate.ts`).
 */
export function databaseName(testData = false): string {
  // A static import would put the lab file name into the store build.
  // The flag test comes first and alone, so that the bundler removes the whole branch from the store build.
  if (process.env.EXPO_PUBLIC_GRAPH_LAB === '1') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    if (testData) return (require('../lab/name') as typeof import('../lab/name')).LAB_DB_NAME;
  }
  return 'mitakke.db';
}

/** Switches `getDb` between the real data and the test data. Only the internal build's panel calls this. */
export function setTestDataActive(active: boolean): void {
  testDataActive = active;
}

export function isTestDataActive(): boolean {
  return testDataActive;
}

function open(name: string): Promise<SQLite.SQLiteDatabase> {
  let db = opened.get(name);
  if (!db) {
    db = (async () => {
      const opening = await SQLite.openDatabaseAsync(name);
      await prepareDb(opening);
      return opening;
    })();
    opened.set(name, db);
  }
  return db;
}

/** The DB the screens show. The DB lives in the app's own area (default location), never in the App Group container. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  return open(databaseName(testDataActive));
}

/** The real DB, whatever data is shown. The share extension's inbox is always imported into this one. */
export function getRealDb(): Promise<SQLite.SQLiteDatabase> {
  return open(databaseName());
}

/** Registration shared by import and manual add. The same normalized URL updates instead of creating. */
export async function saveItem(db: SQLite.SQLiteDatabase, item: NewItem): Promise<void> {
  await db.runAsync(UPSERT_ITEM, ...upsertParams(item));
}

/** Writes the tagging result of an item. */
export async function saveTags(db: SQLite.SQLiteDatabase, id: string, tags: Tags): Promise<void> {
  await db.runAsync(UPDATE_TAGS, ...tagParams(id, tags));
}

/** An item waiting to be tagged, with the page text the model gets (the two tag lists are JSON arrays). */
export type UntaggedItem = {
  id: string;
  url: string;
  platform: Platform;
  status: Item['status'];
  title: string;
  description: string;
  first_paragraph: string;
  page_tags: string;
  hashtags: string;
};

/** The items that wait to be tagged, newest first (at most `limit`). */
export function untaggedItems(db: SQLite.SQLiteDatabase, limit: number): Promise<UntaggedItem[]> {
  return db.getAllAsync<UntaggedItem>(SELECT_UNTAGGED, [limit]);
}

/** How far the tagging is: tagged items over the tagged and waiting ones, or null when nothing waits. */
export async function tagProgressNow(db: SQLite.SQLiteDatabase): Promise<TagProgress | null> {
  return tagProgress(await db.getAllAsync<TagCount>(SELECT_TAG_COUNTS));
}

/** The items that have a topic, for the interest map. */
export async function taggedItems(db: SQLite.SQLiteDatabase): Promise<TaggedItem[]> {
  const rows = await db.getAllAsync<{ id: string; savedAt: number; topic: string; names: string }>(SELECT_TAGGED);
  return rows.map((row) => ({ ...row, names: JSON.parse(row.names) as string[] }));
}

/** Puts the items tagged by a version older than `version` back to `pending`. */
export async function resetOldTags(db: SQLite.SQLiteDatabase, version: number): Promise<void> {
  await db.runAsync(RESET_OLD_TAGS, version);
}

/** Counts a failed tagging of an item; returns its failure count and new status (`failed` at the limit). */
export async function recordTagFailure(
  db: SQLite.SQLiteDatabase,
  id: string,
  version: number,
): Promise<{ failures: number; status: TagStatus } | null> {
  const [row] = await db.getAllAsync<{ tag_failures: number; tag_status: TagStatus }>(RECORD_TAG_FAILURE, [version, MAX_TAG_FAILURES, id]);
  return row ? { failures: row.tag_failures, status: row.tag_status } : null;
}

/** Writes the material for tagging taken from the page. */
export async function saveMaterials(
  db: SQLite.SQLiteDatabase,
  id: string,
  material: { firstParagraph: string; pageTags: string[]; hashtags: string[] },
): Promise<void> {
  await db.runAsync(UPDATE_MATERIALS, ...materialParams(id, material));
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
