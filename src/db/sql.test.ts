import { DatabaseSync } from 'node:sqlite';

import { INSERT_ITEM, SCHEMA, SELECT_ITEMS } from './sql';

function openDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  return db;
}

describe('SQL', () => {
  it('スキーマは何度流してもよい', () => {
    const db = openDb();
    expect(() => db.exec(SCHEMA)).not.toThrow();
  });

  it('登録した項目を保存日時の新しい順に返す', () => {
    const db = openDb();
    const insert = db.prepare(INSERT_ITEM);
    insert.run('a', 'https://example.com/old', '', 1000);
    insert.run('b', 'https://example.com/new', 'メモ', 3000);
    insert.run('c', 'https://example.com/mid', '', 2000);
    const rows = db.prepare(SELECT_ITEMS).all();
    expect(rows.map((r) => r.id)).toEqual(['b', 'c', 'a']);
    expect(rows[0]).toMatchObject({ url: 'https://example.com/new', text: 'メモ', savedAt: 3000 });
  });

  it('同じ ID の再登録で件数が増えない', () => {
    const db = openDb();
    const insert = db.prepare(INSERT_ITEM);
    insert.run('a', 'https://example.com', '', 1000);
    insert.run('a', 'https://example.com', '', 1000);
    expect(db.prepare(SELECT_ITEMS).all()).toHaveLength(1);
  });
});
