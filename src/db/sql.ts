/** SQL の定義はこのファイルだけに置く（純粋な文字列。expo-sqlite に依存しない）。 */

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY NOT NULL,
  url TEXT NOT NULL,
  text TEXT NOT NULL,
  saved_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS items_saved_at ON items (saved_at DESC);
`;

/** 同じ ID の再登録は何もしない（取り込みの途中で落ちても二重にならない）。 */
export const INSERT_ITEM = `
INSERT OR IGNORE INTO items (id, url, text, saved_at) VALUES (?, ?, ?, ?)
`;

export const SELECT_ITEMS = `
SELECT id, url, text, saved_at AS savedAt FROM items ORDER BY saved_at DESC
`;
