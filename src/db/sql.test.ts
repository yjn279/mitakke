import { DatabaseSync } from 'node:sqlite';

import {
  buildSearch,
  DELETE_ITEM,
  metaParams,
  SCHEMA,
  SELECT_ITEMS,
  SELECT_PENDING,
  SELECT_RETRYABLE,
  UPDATE_META,
  UPSERT_ITEM,
  upsertParams,
} from './sql';
import type { MetaResult } from '../meta/resolve';

function openDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  return db;
}

type Db = ReturnType<typeof openDb>;

let counter = 0;
function save(db: Db, url: string, text: string, savedAt: number, id = `id-${counter++}`) {
  db.prepare(UPSERT_ITEM).run(...upsertParams({ id, url, text, savedAt }));
}

function search(db: Db, query: string): string[] {
  const { sql, params } = buildSearch(query);
  return db
    .prepare(sql)
    .all(...params)
    .map((r) => r.url as string);
}

describe('schema and registration', () => {
  it('the schema can run any number of times', () => {
    const db = openDb();
    expect(() => db.exec(SCHEMA)).not.toThrow();
  });

  it('returns registered items newest first', () => {
    const db = openDb();
    save(db, 'https://example.com/old', '', 1000);
    save(db, 'https://example.com/new', 'memo', 3000);
    save(db, 'https://example.com/mid', '', 2000);
    const rows = db.prepare(SELECT_ITEMS).all();
    expect(rows.map((r) => r.url)).toEqual([
      'https://example.com/new',
      'https://example.com/mid',
      'https://example.com/old',
    ]);
    expect(rows[0]).toMatchObject({ text: 'memo', savedAt: 3000 });
  });

  it('registering the same ID again does not add a row', () => {
    const db = openDb();
    save(db, 'https://example.com', '', 1000, 'a');
    save(db, 'https://example.com', '', 1000, 'a');
    expect(db.prepare(SELECT_ITEMS).all()).toHaveLength(1);
  });

  it('saving the same normalized URL again adds no row and updates saved time, URL and shared text', () => {
    const db = openDb();
    save(db, 'https://www.example.com/a?utm_source=x', '\u30e1\u30e2', 1000);
    save(db, 'https://example.com/a/', '', 2000);
    let rows = db.prepare(SELECT_ITEMS).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ url: 'https://example.com/a/', text: '\u30e1\u30e2', savedAt: 2000 });

    save(db, 'https://example.com/a#top', '\u65b0\u3057\u3044\u30e1\u30e2', 3000);
    rows = db.prepare(SELECT_ITEMS).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ text: '\u65b0\u3057\u3044\u30e1\u30e2', savedAt: 3000 });
  });

  it('a share older than the saved one changes neither saved time, URL nor shared text', () => {
    const db = openDb();
    save(db, 'https://example.com/a/', '\u65b0', 3000);
    save(db, 'https://www.example.com/a?utm_source=x', '\u53e4', 1000);
    const rows = db.prepare(SELECT_ITEMS).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ url: 'https://example.com/a/', text: '\u65b0', savedAt: 3000 });
  });

  it('the result is the same whichever order the shares are saved in', () => {
    const shares: [string, string, number][] = [
      ['https://example.com/a?utm_source=1', 'one', 1000],
      ['https://example.com/a?utm_source=2', '', 2000],
      ['https://example.com/a?utm_source=3', 'three', 3000],
    ];
    const finalOf = (order: number[]) => {
      const db = openDb();
      for (const i of order) save(db, shares[i][0], shares[i][1], shares[i][2]);
      return db.prepare(SELECT_ITEMS).get();
    };
    const expected = { url: 'https://example.com/a?utm_source=3', text: 'three', savedAt: 3000 };
    for (const order of [[0, 1, 2], [2, 1, 0], [1, 2, 0], [2, 0, 1]]) {
      expect(finalOf(order)).toMatchObject(expected);
    }
  });

  it('the search index matches the latest content after a re-save', () => {
    const db = openDb();
    save(db, 'https://example.com/a', '\u3075\u308b\u3044\u30e1\u30e2', 1000);
    save(db, 'https://example.com/a?utm_source=x', '\u3042\u305f\u3089\u3057\u3044\u30e1\u30e2', 2000);
    expect(search(db, '\u3075\u308b\u3044')).toEqual([]);
    expect(search(db, '\u3042\u305f\u3089\u3057\u3044')).toEqual(['https://example.com/a?utm_source=x']);
  });

  it('an unreadable URL cannot be registered', () => {
    expect(() => upsertParams({ id: 'a', url: 'cat', text: '', savedAt: 1 })).toThrow();
  });
});

describe('search', () => {
  function seeded() {
    const db = openDb();
    save(db, 'https://www.youtube.com/watch?v=abc', '', 1000);
    save(db, 'https://example.com/recipe', '\u4eca\u591c\u306e\u30ab\u30ec\u30fc\u306e\u4f5c\u308a\u65b9', 2000);
    save(db, 'https://example.com/cat', 'Cat video', 3000);
    save(db, 'https://x.com/a/status/1', '100% done_ok', 4000);
    save(db, 'https://example.org/q', 'say "hi" -x * AND more', 5000);
    return db;
  }

  it('an empty query returns everything newest first', () => {
    expect(search(seeded(), '  \u3000 ')).toHaveLength(5);
  });

  it('English terms of 3+ characters (case-insensitive)', () => {
    expect(search(seeded(), 'CAT')).toEqual(['https://example.com/cat']);
  });

  it('Japanese terms of 3+ characters', () => {
    expect(search(seeded(), '\u30ab\u30ec\u30fc\u306e')).toEqual(['https://example.com/recipe']);
  });

  it('terms of 2 or fewer characters use LIKE', () => {
    expect(search(seeded(), '\u30ab\u30ec')).toEqual(['https://example.com/recipe']);
    expect(search(seeded(), 'hi')).toEqual(['https://example.org/q']);
  });

  it('URL, domain and platform name are searchable', () => {
    expect(search(seeded(), 'recipe')).toEqual(['https://example.com/recipe']);
    expect(search(seeded(), 'example.org')).toEqual(['https://example.org/q']);
    expect(search(seeded(), 'youtube')).toEqual(['https://www.youtube.com/watch?v=abc']);
  });

  it('multiple terms must all match (half-width or full-width space)', () => {
    expect(search(seeded(), 'example video')).toEqual(['https://example.com/cat']);
    expect(search(seeded(), 'example\u3000video')).toEqual(['https://example.com/cat']);
    expect(search(seeded(), 'example \u30ab\u30ec')).toEqual(['https://example.com/recipe']);
    expect(search(seeded(), 'example youtube')).toEqual([]);
  });

  it('FTS syntax characters do not break and are searched literally', () => {
    const db = seeded();
    expect(search(db, '"hi"')).toEqual(['https://example.org/q']);
    expect(search(db, '"')).toEqual(['https://example.org/q']);
    expect(search(db, '*')).toEqual(['https://example.org/q']);
    expect(search(db, '-x')).toEqual(['https://example.org/q']);
    expect(search(db, 'AND')).toEqual(['https://example.org/q']);
    expect(search(db, 'AND more')).toEqual(['https://example.org/q']);
    expect(search(db, '"foo')).toEqual([]);
    expect(search(db, 'NEAR(a b)')).toEqual([]);
  });

  it('LIKE % and _ are literal', () => {
    const db = seeded();
    expect(search(db, '%')).toEqual(['https://x.com/a/status/1']);
    expect(search(db, '_')).toEqual(['https://x.com/a/status/1']);
    expect(search(db, '0%')).toEqual(['https://x.com/a/status/1']);
    expect(search(db, 'e_o')).toEqual(['https://x.com/a/status/1']);
    expect(search(db, '\\')).toEqual([]);
  });

  it('results are newest first', () => {
    expect(search(seeded(), 'example')).toEqual([
      'https://example.org/q',
      'https://example.com/cat',
      'https://example.com/recipe',
    ]);
  });
});

function applyMeta(db: Db, id: string, meta: Partial<MetaResult>) {
  const full: MetaResult = {
    title: null,
    author: null,
    description: null,
    material: { firstParagraph: '', pageTags: [], hashtags: [] },
    thumbnail: null,
    status: 'ok',
    site: '',
    error: null,
    ...meta,
  };
  db.prepare(UPDATE_META).run(...metaParams(id, full));
}

function statusOf(db: Db, id: string): string {
  return db.prepare('SELECT status FROM items WHERE id = ?').get(id)?.status as string;
}

describe('metadata', () => {
  it('right after registration an item is pending and listed as pending', () => {
    const db = openDb();
    save(db, 'https://example.com/a', '', 1000, 'a');
    expect(db.prepare(SELECT_PENDING).all()).toEqual([{ id: 'a', url: 'https://example.com/a' }]);
    expect(db.prepare(SELECT_ITEMS).get()).toMatchObject({ status: 'pending', title: '', author: '', thumbnail: '' });
  });

  it('writing the result removes it from pending and exposes values and status', () => {
    const db = openDb();
    save(db, 'https://example.com/a', '', 1000, 'a');
    applyMeta(db, 'a', { title: 'Title', author: '@jack', thumbnail: 'a.jpg' });
    expect(db.prepare(SELECT_PENDING).all()).toEqual([]);
    expect(db.prepare(SELECT_ITEMS).get()).toMatchObject({
      title: 'Title',
      author: '@jack',
      thumbnail: 'a.jpg',
      status: 'ok',
    });
  });

  it('title, author, description, domain and platform name are searchable (3+ and 2 or fewer characters)', () => {
    const db = openDb();
    save(db, 'https://www.youtube.com/watch?v=abc', '', 1000, 'yt');
    save(db, 'https://example.com/other', '', 2000, 'other');
    applyMeta(db, 'yt', { title: '\u52d5\u7269\u5712\u306e\u8c61', author: 'jawed', description: 'First video on YouTube' });
    applyMeta(db, 'other', {});
    const find = (q: string) => search(db, q);
    const yt = ['https://www.youtube.com/watch?v=abc'];
    expect(find('\u52d5\u7269\u5712')).toEqual(yt);
    expect(find('\u8c61')).toEqual(yt);
    expect(find('jawed')).toEqual(yt);
    expect(find('jw')).toEqual([]);
    expect(find('ja')).toEqual(yt);
    expect(find('First video')).toEqual(yt);
    expect(find('youtube.com')).toEqual(yt);
    expect(find('YouTube')).toEqual(yt);
    expect(find('\u52d5\u7269\u5712 jawed')).toEqual(yt);
    expect(find('\u52d5\u7269\u5712 nothing')).toEqual([]);
  });

  it('writing a result updates the search index so old values no longer match', () => {
    const db = openDb();
    save(db, 'https://example.com/a', '', 1000, 'a');
    applyMeta(db, 'a', { title: 'before title' });
    applyMeta(db, 'a', { title: 'after title' });
    expect(search(db, 'before')).toEqual([]);
    expect(search(db, 'after')).toEqual(['https://example.com/a']);
  });

  it('a failed item returns to pending on re-save; ok does not', () => {
    const db = openDb();
    save(db, 'https://example.com/a', '', 1000, 'a');
    save(db, 'https://example.com/b', '', 1000, 'b');
    applyMeta(db, 'a', { status: 'failed', author: '@kept' });
    applyMeta(db, 'b', { title: 'B' });
    save(db, 'https://example.com/a?utm_source=x', '', 2000, 'a2');
    save(db, 'https://example.com/b', '', 2000, 'b2');
    expect(statusOf(db, 'a')).toBe('pending');
    expect(statusOf(db, 'b')).toBe('ok');
    expect(db.prepare('SELECT author FROM items WHERE id = ?').get('a')).toEqual({ author: '@kept' });
    expect(db.prepare(SELECT_PENDING).all()).toHaveLength(1);
  });

  it('a retry item is read at launch only and returns to pending on re-save', () => {
    const db = openDb();
    save(db, 'https://example.com/a', '', 1000, 'a');
    save(db, 'https://example.com/b', '', 2000, 'b');
    applyMeta(db, 'a', { status: 'retry', author: '@kept' });
    expect(db.prepare(SELECT_PENDING).all()).toEqual([{ id: 'b', url: 'https://example.com/b' }]);
    expect(db.prepare(SELECT_RETRYABLE).all()).toEqual([
      { id: 'b', url: 'https://example.com/b' },
      { id: 'a', url: 'https://example.com/a' },
    ]);
    expect(statusOf(db, 'a')).toBe('retry');
    save(db, 'https://example.com/a', '', 3000, 'a2');
    expect(statusOf(db, 'a')).toBe('pending');
  });

  it('a failed item is not read again until it is saved again', () => {
    const db = openDb();
    save(db, 'https://example.com/a', '', 1000, 'a');
    applyMeta(db, 'a', { status: 'failed' });
    expect(db.prepare(SELECT_RETRYABLE).all()).toEqual([]);
  });

  it('re-saving a pending item keeps it pending', () => {
    const db = openDb();
    save(db, 'https://example.com/a', '', 1000, 'a');
    save(db, 'https://example.com/a', '', 2000, 'a2');
    expect(statusOf(db, 'a')).toBe('pending');
  });
});

describe('delete', () => {
  const indexed = (db: Db, term: string) =>
    db.prepare('SELECT rowid FROM items_fts WHERE items_fts MATCH ?').all(`"${term}"`);

  it('removes the item and its search index entries, and returns the thumbnail name', () => {
    const db = openDb();
    save(db, 'https://example.com/a', 'shared note', 1000, 'a');
    save(db, 'https://example.com/b', '', 2000, 'b');
    applyMeta(db, 'a', { title: 'unique-title', author: 'writer-a', description: 'desc-a', thumbnail: 'a.jpg' });
    expect(indexed(db, 'unique-title')).toHaveLength(1);

    expect(db.prepare(DELETE_ITEM).all('a')).toEqual([{ thumbnail: 'a.jpg' }]);

    expect(db.prepare(SELECT_ITEMS).all().map((r) => r.id)).toEqual(['b']);
    for (const term of ['unique-title', 'writer-a', 'desc-a', 'shared note', 'https://example.com/a']) {
      expect(indexed(db, term)).toEqual([]);
    }
    expect(indexed(db, 'https://example.com/b')).toHaveLength(1);
    // The external-content index must agree with the table.
    expect(() => db.exec("INSERT INTO items_fts(items_fts) VALUES ('integrity-check')")).not.toThrow();
  });

  it('deleting an unknown ID changes nothing', () => {
    const db = openDb();
    save(db, 'https://example.com/a', '', 1000, 'a');
    expect(db.prepare(DELETE_ITEM).all('missing')).toEqual([]);
    expect(db.prepare(SELECT_ITEMS).all()).toHaveLength(1);
  });

  it('the same URL can be saved again after deletion', () => {
    const db = openDb();
    save(db, 'https://example.com/a', '', 1000, 'a');
    db.prepare(DELETE_ITEM).all('a');
    save(db, 'https://example.com/a', '', 2000, 'a2');
    expect(db.prepare(SELECT_ITEMS).all()).toHaveLength(1);
  });
});
