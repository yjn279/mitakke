/** SQL の定義はこのファイルだけに置く（純粋な文字列。expo-sqlite に依存しない）。 */

import type { MetaResult } from '../meta/resolve';
import { domainOf, normalizeUrl, parseUrl, platformOf } from '../lib/url';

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
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ok', 'failed')),
  saved_at INTEGER NOT NULL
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

/**
 * 登録。同じ ID、または同じ正規化 URL があれば新しい項目を作らず、
 * 保存日時・URL・共有テキスト（新しい方が空でなければ）を更新する。
 * 取得に失敗していた項目は取得待ちに戻す（D31）。
 */
export const UPSERT_ITEM = `
INSERT INTO items (id, url, normalized_url, text, platform, domain, saved_at)
VALUES (?, ?, ?, ?, ?, ?, ?)
ON CONFLICT DO UPDATE SET
  url = excluded.url,
  text = CASE WHEN excluded.text <> '' THEN excluded.text ELSE items.text END,
  saved_at = excluded.saved_at,
  status = CASE WHEN items.status = 'failed' THEN 'pending' ELSE items.status END
`;

/** 取得待ちの項目 */
export const SELECT_PENDING = "SELECT id, url FROM items WHERE status = 'pending' ORDER BY saved_at DESC";

export const UPDATE_META = `
UPDATE items SET title = ?, author = ?, description = ?, thumbnail = ?, status = ? WHERE id = ?
`;

/** UPDATE_META に渡す値。無い値は空文字で持つ（検索の連結が NULL にならないように）。 */
export function metaParams(id: string, meta: MetaResult): [string, string, string, string, string, string] {
  return [meta.title ?? '', meta.author ?? '', meta.description ?? '', meta.thumbnail ?? '', meta.status, id];
}

export type NewItem = {
  id: string;
  url: string;
  text: string;
  /** Unix ミリ秒 */
  savedAt: number;
};

/** UPSERT_ITEM に渡す値。正規化 URL・プラットフォーム・ドメインは URL から決める。 */
export function upsertParams(item: NewItem): [string, string, string, string, string, string, number] {
  const parsed = parseUrl(item.url);
  if (!parsed) throw new Error(`URL として読めません: ${item.url}`);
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

const COLUMNS = 'id, url, text, title, author, thumbnail, status, saved_at AS savedAt';

export const SELECT_ITEMS = `SELECT ${COLUMNS} FROM items ORDER BY saved_at DESC`;

const SEARCH_TEXT =
  '(url || char(10) || text || char(10) || domain || char(10) || platform || char(10) || title || char(10) || author || char(10) || description)';
const TRIGRAM_MIN_LENGTH = 3;

/**
 * 検索語（空白で区切った複数の語）をすべて含む項目を新しい順に返す SQL と引数。
 * 3文字以上の語は FTS5 の trigram、2文字以下の語は LIKE。語は構文として解釈させない。
 */
export function buildSearch(query: string): { sql: string; params: string[] } {
  const terms = query.split(/[\s　]+/).filter(Boolean);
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
