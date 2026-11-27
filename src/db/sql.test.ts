import { DatabaseSync } from 'node:sqlite';

import {
  buildSearch,
  metaParams,
  SCHEMA,
  SELECT_ITEMS,
  SELECT_PENDING,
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

describe('スキーマと登録', () => {
  it('スキーマは何度流してもよい', () => {
    const db = openDb();
    expect(() => db.exec(SCHEMA)).not.toThrow();
  });

  it('登録した項目を保存日時の新しい順に返す', () => {
    const db = openDb();
    save(db, 'https://example.com/old', '', 1000);
    save(db, 'https://example.com/new', 'メモ', 3000);
    save(db, 'https://example.com/mid', '', 2000);
    const rows = db.prepare(SELECT_ITEMS).all();
    expect(rows.map((r) => r.url)).toEqual([
      'https://example.com/new',
      'https://example.com/mid',
      'https://example.com/old',
    ]);
    expect(rows[0]).toMatchObject({ text: 'メモ', savedAt: 3000 });
  });

  it('同じ ID の再登録で件数が増えない', () => {
    const db = openDb();
    save(db, 'https://example.com', '', 1000, 'a');
    save(db, 'https://example.com', '', 1000, 'a');
    expect(db.prepare(SELECT_ITEMS).all()).toHaveLength(1);
  });

  it('同じ正規化 URL の再保存で件数が増えず、保存日時・URL・共有テキストが更新される', () => {
    const db = openDb();
    save(db, 'https://www.example.com/a?utm_source=x', 'メモ', 1000);
    save(db, 'https://example.com/a/', '', 2000);
    let rows = db.prepare(SELECT_ITEMS).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ url: 'https://example.com/a/', text: 'メモ', savedAt: 2000 });

    save(db, 'https://example.com/a#top', '新しいメモ', 3000);
    rows = db.prepare(SELECT_ITEMS).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ text: '新しいメモ', savedAt: 3000 });
  });

  it('再保存の後も検索の索引が最新の内容に一致する', () => {
    const db = openDb();
    save(db, 'https://example.com/a', 'ふるいメモ', 1000);
    save(db, 'https://example.com/a?utm_source=x', 'あたらしいメモ', 2000);
    expect(search(db, 'ふるい')).toEqual([]);
    expect(search(db, 'あたらしい')).toEqual(['https://example.com/a?utm_source=x']);
  });

  it('URL として読めない項目は登録できない', () => {
    expect(() => upsertParams({ id: 'a', url: 'cat', text: '', savedAt: 1 })).toThrow();
  });
});

describe('検索', () => {
  function seeded() {
    const db = openDb();
    save(db, 'https://www.youtube.com/watch?v=abc', '', 1000);
    save(db, 'https://example.com/recipe', '今夜のカレーの作り方', 2000);
    save(db, 'https://example.com/cat', 'Cat video', 3000);
    save(db, 'https://x.com/a/status/1', '100% done_ok', 4000);
    save(db, 'https://example.org/q', 'say "hi" -x * AND more', 5000);
    return db;
  }

  it('空の検索語は全件を新しい順に返す', () => {
    expect(search(seeded(), '  　 ')).toHaveLength(5);
  });

  it('3文字以上の英語の語（大文字小文字を区別しない）', () => {
    expect(search(seeded(), 'CAT')).toEqual(['https://example.com/cat']);
  });

  it('3文字以上の日本語の語', () => {
    expect(search(seeded(), 'カレーの')).toEqual(['https://example.com/recipe']);
  });

  it('2文字以下の語は LIKE で探す', () => {
    expect(search(seeded(), 'カレ')).toEqual(['https://example.com/recipe']);
    expect(search(seeded(), 'hi')).toEqual(['https://example.org/q']);
  });

  it('URL・ドメイン・プラットフォーム名でも探せる', () => {
    expect(search(seeded(), 'recipe')).toEqual(['https://example.com/recipe']);
    expect(search(seeded(), 'example.org')).toEqual(['https://example.org/q']);
    expect(search(seeded(), 'youtube')).toEqual(['https://www.youtube.com/watch?v=abc']);
  });

  it('複数の語はすべてを含むものだけ（半角・全角の空白区切り）', () => {
    expect(search(seeded(), 'example video')).toEqual(['https://example.com/cat']);
    expect(search(seeded(), 'example　video')).toEqual(['https://example.com/cat']);
    expect(search(seeded(), 'example カレ')).toEqual(['https://example.com/recipe']);
    expect(search(seeded(), 'example youtube')).toEqual([]);
  });

  it('FTS の構文になる文字を打っても落ちず、文字として探す', () => {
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

  it('LIKE の % と _ は文字として扱う', () => {
    const db = seeded();
    expect(search(db, '%')).toEqual(['https://x.com/a/status/1']);
    expect(search(db, '_')).toEqual(['https://x.com/a/status/1']);
    expect(search(db, '0%')).toEqual(['https://x.com/a/status/1']);
    expect(search(db, 'e_o')).toEqual(['https://x.com/a/status/1']);
    expect(search(db, '\\')).toEqual([]);
  });

  it('結果は保存日時の新しい順', () => {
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
    thumbnail: null,
    status: 'ok',
    error: null,
    ...meta,
  };
  db.prepare(UPDATE_META).run(...metaParams(id, full));
}

function statusOf(db: Db, id: string): string {
  return db.prepare('SELECT status FROM items WHERE id = ?').get(id)?.status as string;
}

describe('メタデータ', () => {
  it('登録直後は取得待ちで、取得待ちの一覧に出る', () => {
    const db = openDb();
    save(db, 'https://example.com/a', '', 1000, 'a');
    expect(db.prepare(SELECT_PENDING).all()).toEqual([{ id: 'a', url: 'https://example.com/a' }]);
    expect(db.prepare(SELECT_ITEMS).get()).toMatchObject({ status: 'pending', title: '', author: '', thumbnail: '' });
  });

  it('取得結果を書くと取得待ちから外れ、値と状態が読める', () => {
    const db = openDb();
    save(db, 'https://example.com/a', '', 1000, 'a');
    applyMeta(db, 'a', { title: 'タイトル', author: '@jack', thumbnail: 'a.jpg' });
    expect(db.prepare(SELECT_PENDING).all()).toEqual([]);
    expect(db.prepare(SELECT_ITEMS).get()).toMatchObject({
      title: 'タイトル',
      author: '@jack',
      thumbnail: 'a.jpg',
      status: 'ok',
    });
  });

  it('タイトル・発信者・説明文・ドメイン・プラットフォーム名で検索に当たる（3文字以上と2文字以下）', () => {
    const db = openDb();
    save(db, 'https://www.youtube.com/watch?v=abc', '', 1000, 'yt');
    save(db, 'https://example.com/other', '', 2000, 'other');
    applyMeta(db, 'yt', { title: '動物園の象', author: 'jawed', description: 'First video on YouTube' });
    applyMeta(db, 'other', {});
    const find = (q: string) => search(db, q);
    const yt = ['https://www.youtube.com/watch?v=abc'];
    expect(find('動物園')).toEqual(yt);
    expect(find('象')).toEqual(yt);
    expect(find('jawed')).toEqual(yt);
    expect(find('jw')).toEqual([]);
    expect(find('ja')).toEqual(yt);
    expect(find('First video')).toEqual(yt);
    expect(find('youtube.com')).toEqual(yt);
    expect(find('YouTube')).toEqual(yt);
    expect(find('動物園 jawed')).toEqual(yt);
    expect(find('動物園 nothing')).toEqual([]);
  });

  it('取得結果の書き込みで検索の索引が更新され、古い値では当たらなくなる', () => {
    const db = openDb();
    save(db, 'https://example.com/a', '', 1000, 'a');
    applyMeta(db, 'a', { title: 'before title' });
    applyMeta(db, 'a', { title: 'after title' });
    expect(search(db, 'before')).toEqual([]);
    expect(search(db, 'after')).toEqual(['https://example.com/a']);
  });

  it('failed の項目は再保存で取得待ちに戻り、ok は戻らない', () => {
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

  it('取得待ちの再保存は取得待ちのまま', () => {
    const db = openDb();
    save(db, 'https://example.com/a', '', 1000, 'a');
    save(db, 'https://example.com/a', '', 2000, 'a2');
    expect(statusOf(db, 'a')).toBe('pending');
  });
});
