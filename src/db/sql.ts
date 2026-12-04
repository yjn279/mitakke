/** SQL definitions live only in this file (pure strings; no expo-sqlite). */

import type { MetaResult } from '../meta/resolve';
import { domainOf, normalizeUrl, parseUrl, platformOf } from '../lib/url';

/** Tagging state of an item: waiting, tagged, nothing to tag from, or given up. */
export type TagStatus = 'pending' | 'done' | 'skipped' | 'failed';

/**
 * Columns that `prepareDb` adds to an existing DB, in order. `definition` is what follows the column name in
 * `ALTER TABLE` (and in `SCHEMA`, which carries the same text for a new DB).
 * - `site`: site name decided when the fetch result was saved.
 * - `topic`: the one topic of the item (a name of the fixed list), empty until tagged.
 * - `tag_names`: JSON array of 0 to 3 names copied from the page, in display order.
 * - `tag_status`, `tag_version`: tagging state and the version of the tagging rules that produced it.
 * - `tag_failures`: how many times tagging this item has failed since its last reset.
 * - `first_paragraph`, `page_tags`, `hashtags`: material for tagging (the latter two are JSON arrays of strings).
 */
export const ITEM_COLUMNS = [
  { name: 'site', type: 'TEXT', definition: "TEXT NOT NULL DEFAULT ''" },
  { name: 'topic', type: 'TEXT', definition: "TEXT NOT NULL DEFAULT ''" },
  {
    name: 'tag_names',
    type: 'TEXT',
    definition: "TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(tag_names) AND json_array_length(tag_names) <= 3)",
  },
  {
    name: 'tag_status',
    type: 'TEXT',
    definition:
      "TEXT NOT NULL DEFAULT 'pending' CHECK (tag_status IN ('pending', 'done', 'skipped', 'failed') AND (tag_status <> 'done' OR topic <> ''))",
  },
  { name: 'tag_version', type: 'INTEGER', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { name: 'tag_failures', type: 'INTEGER', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { name: 'first_paragraph', type: 'TEXT', definition: "TEXT NOT NULL DEFAULT ''" },
  { name: 'page_tags', type: 'TEXT', definition: "TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(page_tags))" },
  { name: 'hashtags', type: 'TEXT', definition: "TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(hashtags))" },
] as const;

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY NOT NULL,
  url TEXT NOT NULL,
  normalized_url TEXT NOT NULL UNIQUE,
  text TEXT NOT NULL,
  platform TEXT NOT NULL,
  domain TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  thumbnail TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ok', 'failed', 'retry')),
  saved_at INTEGER NOT NULL,
  ${ITEM_COLUMNS.map((column) => `${column.name} ${column.definition}`).join(',\n  ')}
);
CREATE INDEX IF NOT EXISTS items_saved_at ON items (saved_at DESC);

CREATE VIRTUAL TABLE IF NOT EXISTS items_fts USING fts5(
  url, text, domain, platform, title, author, description,
  content='items', content_rowid='rowid', tokenize='trigram'
);
CREATE TRIGGER IF NOT EXISTS items_ai AFTER INSERT ON items BEGIN
  INSERT INTO items_fts (rowid, url, text, domain, platform, title, author, description)
  VALUES (new.rowid, new.url, new.text, new.domain, new.platform, new.title, new.author, new.description);
END;
CREATE TRIGGER IF NOT EXISTS items_ad AFTER DELETE ON items BEGIN
  INSERT INTO items_fts (items_fts, rowid, url, text, domain, platform, title, author, description)
  VALUES ('delete', old.rowid, old.url, old.text, old.domain, old.platform, old.title, old.author, old.description);
END;
CREATE TRIGGER IF NOT EXISTS items_au AFTER UPDATE ON items BEGIN
  INSERT INTO items_fts (items_fts, rowid, url, text, domain, platform, title, author, description)
  VALUES ('delete', old.rowid, old.url, old.text, old.domain, old.platform, old.title, old.author, old.description);
  INSERT INTO items_fts (rowid, url, text, domain, platform, title, author, description)
  VALUES (new.rowid, new.url, new.text, new.domain, new.platform, new.title, new.author, new.description);
END;
`;

/** Columns added after the first release are added to an existing DB by `prepareDb` (`src/db/index.ts`). */
export const TABLE_INFO = 'PRAGMA table_info(items)';

export const addColumn = (column: (typeof ITEM_COLUMNS)[number]) =>
  `ALTER TABLE items ADD COLUMN ${column.name} ${column.definition}`;

export const UPDATE_TAGS = 'UPDATE items SET topic = ?, tag_names = ?, tag_status = ?, tag_version = ? WHERE id = ?';

export const UPDATE_MATERIALS = 'UPDATE items SET first_paragraph = ?, page_tags = ?, hashtags = ? WHERE id = ?';

/** After this many failures an item becomes `failed` and is not tried again until the next tagging version. */
export const MAX_TAG_FAILURES = 3;

/** Items waiting to be tagged, newest first. Items whose page was not fetched yet (`pending`, `retry`) wait for the fetch. */
export const SELECT_UNTAGGED =
  "SELECT id, url, platform, status, title, description, first_paragraph, page_tags, hashtags FROM items WHERE tag_status = 'pending' AND status IN ('ok', 'failed') ORDER BY saved_at DESC LIMIT ?";

/** How many items are in each tagging state. */
export const SELECT_TAG_COUNTS = 'SELECT tag_status AS status, COUNT(*) AS count FROM items GROUP BY tag_status';

/** What the interest map draws: the items that have a topic (also those waiting to be tagged again), with their names as a JSON array. */
export const SELECT_TAGGED = "SELECT id, saved_at AS savedAt, topic, tag_names AS names FROM items WHERE topic <> ''";

/** Puts the items tagged by an older version (or failed before) back to `pending`. Their topic stays until they are tagged again. */
export const RESET_OLD_TAGS =
  "UPDATE items SET tag_status = 'pending', tag_failures = 0 WHERE tag_version < ? AND (tag_status <> 'pending' OR tag_failures > 0)";

/** Counts one failure (params: version, limit, id). The item becomes `failed` at the limit. */
export const RECORD_TAG_FAILURE = `UPDATE items SET tag_failures = tag_failures + 1, tag_version = ?,
  tag_status = CASE WHEN tag_failures + 1 >= ? THEN 'failed' ELSE tag_status END WHERE id = ? RETURNING tag_failures, tag_status`;

export type Tags = { topic: string; names: string[]; status: TagStatus; version: number };

export const MAX_TAG_NAMES = 3;

/** Values for UPDATE_TAGS. Only one topic and up to 3 names can be written; a tagged item needs its topic. */
export function tagParams(id: string, tags: Tags): [string, string, string, number, string] {
  if (tags.names.length > MAX_TAG_NAMES) throw new Error(`At most ${MAX_TAG_NAMES} names: ${tags.names.length}`);
  if (tags.status === 'done' && !tags.topic) throw new Error('A tagged item needs a topic');
  return [tags.topic, JSON.stringify(tags.names), tags.status, tags.version, id];
}

/** Values for UPDATE_MATERIALS. */
export function materialParams(
  id: string,
  material: { firstParagraph: string; pageTags: string[]; hashtags: string[] },
): [string, string, string, string] {
  return [material.firstParagraph, JSON.stringify(material.pageTags), JSON.stringify(material.hashtags), id];
}

/**
 * Registration. The same ID or the same normalized URL updates the existing item instead of
 * creating a new one. The newest share wins: the saved time is the later of the two, and the URL and the
 * shared text (if not empty) change only when the new share is not older. An item whose fetch failed or
 * is waiting to retry goes back to pending.
 */
export const UPSERT_ITEM = `
INSERT INTO items (id, url, normalized_url, text, platform, domain, saved_at)
VALUES (?, ?, ?, ?, ?, ?, ?)
ON CONFLICT DO UPDATE SET
  url = CASE WHEN excluded.saved_at >= items.saved_at THEN excluded.url ELSE items.url END,
  text = CASE WHEN excluded.saved_at >= items.saved_at AND excluded.text <> '' THEN excluded.text ELSE items.text END,
  saved_at = MAX(items.saved_at, excluded.saved_at),
  status = CASE WHEN items.status IN ('failed', 'retry') THEN 'pending' ELSE items.status END
`;

/** Deletes an item and returns its thumbnail name. The search index is cleared by the trigger. */
export const DELETE_ITEM = 'DELETE FROM items WHERE id = ? RETURNING thumbnail';

/** Items waiting for metadata */
export const SELECT_PENDING = "SELECT id, url FROM items WHERE status = 'pending' ORDER BY saved_at DESC";

/** Pending items, and those that stopped on a network failure or timeout. Read at launch and on returning to the foreground. */
export const SELECT_RETRYABLE =
  "SELECT id, url FROM items WHERE status IN ('pending', 'retry') ORDER BY saved_at DESC";

export const UPDATE_META = `
UPDATE items SET title = ?, author = ?, description = ?, thumbnail = ?, status = ?, site = ? WHERE id = ?
`;

/** Values for UPDATE_META. Missing values are empty strings (so the search concatenation never becomes NULL). */
export function metaParams(
  id: string,
  meta: MetaResult,
): [string, string, string, string, string, string, string] {
  return [meta.title ?? '', meta.author ?? '', meta.description ?? '', meta.thumbnail ?? '', meta.status, meta.site, id];
}

export type NewItem = {
  id: string;
  url: string;
  text: string;
  /** Unix milliseconds */
  savedAt: number;
};

/** Values for UPSERT_ITEM. The normalized URL, platform and domain come from the URL. */
export function upsertParams(item: NewItem): [string, string, string, string, string, string, number] {
  const parsed = parseUrl(item.url);
  if (!parsed) throw new Error(`Not a readable URL: ${item.url}`);
  return [
    item.id,
    item.url,
    normalizeUrl(item.url),
    item.text,
    platformOf(parsed.host),
    domainOf(parsed.host),
    item.savedAt,
  ];
}

const COLUMNS = 'id, url, text, platform, domain, title, author, thumbnail, status, saved_at AS savedAt, site';

export const SELECT_ITEMS = `SELECT ${COLUMNS} FROM items ORDER BY saved_at DESC`;

const SEARCH_TEXT =
  '(url || char(10) || text || char(10) || domain || char(10) || platform || char(10) || title || char(10) || author || char(10) || description)';
const TRIGRAM_MIN_LENGTH = 3;

/**
 * SQL and parameters returning, newest first, the items containing every term (terms are
 * separated by whitespace). Terms of 3+ characters use FTS5 trigram, 2 or fewer use LIKE.
 * Terms are never interpreted as syntax.
 */
export function buildSearch(query: string): { sql: string; params: string[] } {
  const terms = query.split(/\s+/).filter(Boolean);
  if (terms.length === 0) return { sql: SELECT_ITEMS, params: [] };
  const conditions: string[] = [];
  const params: string[] = [];
  for (const term of terms) {
    if ([...term].length >= TRIGRAM_MIN_LENGTH) {
      conditions.push('rowid IN (SELECT rowid FROM items_fts WHERE items_fts MATCH ?)');
      params.push(`"${term.replaceAll('"', '""')}"`);
    } else {
      conditions.push(`${SEARCH_TEXT} LIKE ? ESCAPE '\\'`);
      params.push(`%${term.replace(/[\\%_]/g, '\\$&')}%`);
    }
  }
  return {
    sql: `SELECT ${COLUMNS} FROM items WHERE ${conditions.join(' AND ')} ORDER BY saved_at DESC`,
    params,
  };
}
