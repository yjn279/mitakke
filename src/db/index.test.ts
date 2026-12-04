import { DatabaseSync } from 'node:sqlite';

import { deleteItem, prepareDb } from './index';
import {
  buildSearch,
  ITEM_COLUMNS,
  materialParams,
  metaParams,
  SELECT_ITEMS,
  tagParams,
  UPDATE_MATERIALS,
  UPDATE_META,
  UPDATE_TAGS,
  UPSERT_ITEM,
  upsertParams,
} from './sql';
import { resolveMeta } from '../meta/resolve';
import { deleteThumbnail } from '../meta/thumbnails';

jest.mock('expo-sqlite', () => ({}));
jest.mock('../meta/thumbnails', () => ({ deleteThumbnail: jest.fn() }));

describe('deleteItem', () => {
  it('deletes the row and its thumbnail file by the time it resolves', async () => {
    const db = { getAllAsync: jest.fn().mockResolvedValue([{ thumbnail: 'a.jpg' }]) };
    await deleteItem(db as never, 'a');
    expect(db.getAllAsync).toHaveBeenCalledWith(expect.stringContaining('DELETE'), ['a']);
    expect(deleteThumbnail).toHaveBeenCalledWith('a.jpg');
  });

  it('leaves files alone when the item has no thumbnail', async () => {
    (deleteThumbnail as jest.Mock).mockClear();
    const db = { getAllAsync: jest.fn().mockResolvedValue([{ thumbnail: '' }]) };
    await deleteItem(db as never, 'a');
    expect(deleteThumbnail).not.toHaveBeenCalled();
  });
});

/** The `SCHEMA` of d13e232 (before the `site` column), kept as a string. */
const OLD_SCHEMA = `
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

/** Runs the real `prepareDb` on node:sqlite through the two methods it uses. */
function asyncOf(db: DatabaseSync) {
  return {
    execAsync: async (sql: string) => db.exec(sql),
    getAllAsync: async <T>(sql: string) => db.prepare(sql).all() as T[],
  };
}

const columnNames = (db: DatabaseSync) =>
  (db.prepare('PRAGMA table_info(items)').all() as { name: string }[]).map((c) => c.name);

const found = (db: DatabaseSync, query: string) => {
  const { sql, params } = buildSearch(query);
  return db.prepare(sql).all(...params).map((row) => row.id);
};

function oldDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(OLD_SCHEMA);
  db.prepare(
    "INSERT INTO items (id, url, normalized_url, text, platform, domain, title, author, saved_at, status) VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, 'ok')",
  ).run('a', 'https://example.com/a', 'https://example.com/a', 'web', 'example.com', 'Recipe notes', 'Jane', 1000);
  db.prepare(
    "INSERT INTO items (id, url, normalized_url, text, platform, domain, title, saved_at) VALUES (?, ?, ?, '', ?, ?, ?, ?)",
  ).run('b', 'https://youtu.be/b', 'https://youtube.com/watch?v=b', 'youtube', 'youtu.be', 'Zoo', 2000);
  return db;
}

describe('prepareDb', () => {
  it('adds the site column to a DB made by the old schema, keeping rows and search', async () => {
    const db = oldDb();
    expect(columnNames(db)).not.toContain('site');
    await prepareDb(asyncOf(db));
    expect(columnNames(db)).toContain('site');
    const rows = db.prepare('SELECT id, title, author, site FROM items ORDER BY saved_at').all();
    expect(rows).toEqual([
      { id: 'a', title: 'Recipe notes', author: 'Jane', site: '' },
      { id: 'b', title: 'Zoo', author: '', site: '' },
    ]);
    expect(found(db, 'Recipe')).toEqual(['a']);
    expect(found(db, 'Jane')).toEqual(['a']);
    expect(found(db, 'zo')).toEqual(['b']);
    expect(db.prepare(SELECT_ITEMS).all()).toHaveLength(2);
  });

  it('opening twice gives the same result', async () => {
    const db = oldDb();
    await prepareDb(asyncOf(db));
    const once = db.prepare('SELECT * FROM items ORDER BY id').all();
    await prepareDb(asyncOf(db));
    expect(db.prepare('SELECT * FROM items ORDER BY id').all()).toEqual(once);
    expect(columnNames(db).filter((name) => name === 'site')).toHaveLength(1);
  });

  it('a new DB has the site column from the start', async () => {
    const db = new DatabaseSync(':memory:');
    await prepareDb(asyncOf(db));
    expect(columnNames(db)).toContain('site');
    expect(columnNames(db).filter((name) => name === 'site')).toHaveLength(1);
  });

  it('a failure to alter is raised, not swallowed', async () => {
    const db = oldDb();
    await expect(
      prepareDb({ ...asyncOf(db), execAsync: async (sql: string) => (sql.startsWith('ALTER') ? Promise.reject(new Error('locked')) : db.exec(sql)) }),
    ).rejects.toThrow('locked');
  });
});

describe('tag columns', () => {
  const names = ITEM_COLUMNS.map((column) => column.name);

  it('an old DB gets every column, keeps its rows, and its items are untagged', async () => {
    const db = oldDb();
    const before = db.prepare('SELECT * FROM items ORDER BY id').all();
    await prepareDb(asyncOf(db));
    expect(columnNames(db)).toEqual(expect.arrayContaining(names));
    const rows = db.prepare('SELECT * FROM items ORDER BY id').all();
    expect(rows.map(({ id, url, title, author, saved_at, status }) => ({ id, url, title, author, saved_at, status }))).toEqual(
      before.map(({ id, url, title, author, saved_at, status }) => ({ id, url, title, author, saved_at, status })),
    );
    for (const row of rows) {
      expect(row).toMatchObject({ topic: '', tag_names: '[]', tag_status: 'pending', tag_version: 0, first_paragraph: '', page_tags: '[]', hashtags: '[]' });
    }
    expect(found(db, 'Recipe')).toEqual(['a']);
    expect(db.prepare(SELECT_ITEMS).all()).toHaveLength(2);
  });

  it('a DB that was stopped halfway is finished', async () => {
    const db = oldDb();
    db.exec("ALTER TABLE items ADD COLUMN site TEXT NOT NULL DEFAULT ''; ALTER TABLE items ADD COLUMN topic TEXT NOT NULL DEFAULT ''");
    await prepareDb(asyncOf(db));
    expect(columnNames(db)).toEqual(expect.arrayContaining(names));
  });

  it('a column with another type raises', async () => {
    const db = oldDb();
    db.exec('ALTER TABLE items ADD COLUMN tag_version TEXT');
    await expect(prepareDb(asyncOf(db))).rejects.toThrow('items.tag_version is TEXT, expected INTEGER');
  });

  it('an old DB and a new DB end with the same columns', async () => {
    const old = oldDb();
    await prepareDb(asyncOf(old));
    const fresh = new DatabaseSync(':memory:');
    await prepareDb(asyncOf(fresh));
    expect(columnNames(old).sort()).toEqual(columnNames(fresh).sort());
  });

  async function ready() {
    const db = oldDb();
    await prepareDb(asyncOf(db));
    return db;
  }

  it('saves a topic, up to 3 names in order, the status, the version and the material', async () => {
    const db = await ready();
    db.prepare(UPDATE_TAGS).run(...tagParams('a', { topic: '料理', names: ['肉じゃが', 'Swift', '富士山'], status: 'done', version: 1 }));
    db.prepare(UPDATE_MATERIALS).run(...materialParams('a', { firstParagraph: '最初の段落', pageTags: ['x', 'y'], hashtags: ['#z'] }));
    const row = db.prepare('SELECT * FROM items WHERE id = ?').get('a') as Record<string, string | number>;
    expect(row).toMatchObject({ topic: '料理', tag_status: 'done', tag_version: 1, first_paragraph: '最初の段落' });
    expect(JSON.parse(row.tag_names as string)).toEqual(['肉じゃが', 'Swift', '富士山']);
    expect(JSON.parse(row.page_tags as string)).toEqual(['x', 'y']);
    expect(JSON.parse(row.hashtags as string)).toEqual(['#z']);
    expect(found(db, 'Recipe')).toEqual(['a']);
  });

  it('cannot hold 4 names, a missing topic on a tagged item, or an unknown status', async () => {
    const db = await ready();
    expect(() => tagParams('a', { topic: 'T', names: ['1', '2', '3', '4'], status: 'done', version: 1 })).toThrow();
    expect(() => tagParams('a', { topic: '', names: [], status: 'done', version: 1 })).toThrow();
    expect(() => db.prepare("UPDATE items SET tag_names = '[\"1\",\"2\",\"3\",\"4\"]' WHERE id = 'a'").run()).toThrow();
    expect(() => db.prepare("UPDATE items SET tag_status = 'done' WHERE id = 'a'").run()).toThrow();
    expect(() => db.prepare("UPDATE items SET tag_status = 'x' WHERE id = 'a'").run()).toThrow();
    expect(() => db.prepare("UPDATE items SET page_tags = 'not json' WHERE id = 'a'").run()).toThrow();
    db.prepare(UPDATE_TAGS).run(...tagParams('a', { topic: '', names: [], status: 'skipped', version: 1 }));
    expect(db.prepare("SELECT tag_status FROM items WHERE id = 'a'").get()).toEqual({ tag_status: 'skipped' });
  });

  it('deleting an item removes its tags and leaves the other item and the search alone', async () => {
    const db = await ready();
    db.prepare(UPDATE_TAGS).run(...tagParams('a', { topic: '料理', names: ['肉じゃが'], status: 'done', version: 1 }));
    db.prepare(UPDATE_TAGS).run(...tagParams('b', { topic: '動物', names: ['Zoo'], status: 'done', version: 1 }));
    db.prepare('DELETE FROM items WHERE id = ?').run('a');
    expect(db.prepare('SELECT id, topic, tag_names FROM items').all()).toEqual([{ id: 'b', topic: '動物', tag_names: '["Zoo"]' }]);
    expect(found(db, 'Recipe')).toEqual([]);
    expect(found(db, 'Zoo')).toEqual(['b']);
  });

  it('saving the same URL again keeps the tags', async () => {
    const db = await ready();
    db.prepare(UPDATE_TAGS).run(...tagParams('a', { topic: '料理', names: ['肉じゃが'], status: 'done', version: 1 }));
    db.prepare(UPSERT_ITEM).run(...upsertParams({ id: 'a2', url: 'https://example.com/a', text: 'memo', savedAt: 3000 }));
    expect(db.prepare("SELECT topic, tag_status FROM items WHERE id = 'a'").get()).toEqual({ topic: '料理', tag_status: 'done' });
  });
});

describe('saving the fetch result', () => {
  async function savedSite(web: string, html: string | Error) {
    const db = new DatabaseSync(':memory:');
    await prepareDb(asyncOf(db));
    db.prepare(UPSERT_ITEM).run(...upsertParams({ id: 'a', url: web, text: '', savedAt: 1 }));
    const io = {
      get: async (url: string) => {
        if (html instanceof Error) throw html;
        return { status: 200, text: html, url };
      },
      saveThumbnail: async () => 'a.jpg',
    };
    const meta = await resolveMeta(web, io);
    db.prepare(UPDATE_META).run(...metaParams('a', meta));
    return db.prepare('SELECT status, site FROM items WHERE id = ?').get('a');
  }

  it('writes the site on success and on failure', async () => {
    const page = 'https://www.example.com/a';
    expect(await savedSite(page, '<title>T</title><meta property="og:site_name" content="My Blog">')).toEqual({ status: 'ok', site: 'My Blog' });
    expect(await savedSite(page, '<title>T</title>')).toEqual({ status: 'ok', site: 'Example' });
    expect(await savedSite(page, '<html></html>')).toEqual({ status: 'failed', site: 'Example' });
    expect(await savedSite(page, new Error('offline'))).toEqual({ status: 'retry', site: 'Example' });
  });
});

describe('which DB is opened', () => {
  const original = process.env.EXPO_PUBLIC_GRAPH_LAB;
  const open = jest.fn(async (name: string) => ({ name, execAsync: async () => {}, getAllAsync: async () => [{ name: 'site', type: 'TEXT' }] }));
  let db: typeof import('./index');

  beforeEach(() => {
    jest.resetModules();
    open.mockClear();
    jest.doMock('expo-sqlite', () => ({ openDatabaseAsync: open }));
    jest.doMock('../meta/thumbnails', () => ({ deleteThumbnail: jest.fn() }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    db = require('./index');
  });
  afterEach(() => {
    if (original === undefined) delete process.env.EXPO_PUBLIC_GRAPH_LAB;
    else process.env.EXPO_PUBLIC_GRAPH_LAB = original;
  });
  const nameOf = async (open: Promise<unknown>) => ((await open) as { name: string }).name;

  it('is the real DB in the store build, even if test data is asked for', async () => {
    delete process.env.EXPO_PUBLIC_GRAPH_LAB;
    expect(db.databaseName()).toBe('mitakke.db');
    expect(db.databaseName(true)).toBe('mitakke.db');
    process.env.EXPO_PUBLIC_GRAPH_LAB = '0';
    expect(db.databaseName(true)).toBe('mitakke.db');
    db.setTestDataActive(true);
    expect(await nameOf(db.getDb())).toBe('mitakke.db');
  });

  it('starts on the real DB in the lab build', async () => {
    process.env.EXPO_PUBLIC_GRAPH_LAB = '1';
    expect(db.isTestDataActive()).toBe(false);
    expect(db.databaseName()).toBe('mitakke.db');
    expect(await nameOf(db.getDb())).toBe('mitakke.db');
  });

  it('switches to the lab DB for test data and back to the real DB', async () => {
    process.env.EXPO_PUBLIC_GRAPH_LAB = '1';
    db.setTestDataActive(true);
    expect(db.databaseName(true)).toBe('mitakke-lab.db');
    expect(await nameOf(db.getDb())).toBe('mitakke-lab.db');
    db.setTestDataActive(false);
    expect(await nameOf(db.getDb())).toBe('mitakke.db');
    expect(open.mock.calls.map(([name]) => name)).toEqual(['mitakke-lab.db', 'mitakke.db']);
  });

  it('always gives the real DB for the inbox, whichever data is shown', async () => {
    process.env.EXPO_PUBLIC_GRAPH_LAB = '1';
    db.setTestDataActive(true);
    expect(await nameOf(db.getRealDb())).toBe('mitakke.db');
    expect(await nameOf(db.getDb())).toBe('mitakke-lab.db');
  });
});
