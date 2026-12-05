import { DatabaseSync } from 'node:sqlite';

import { ContentError } from '../meta/errors';
import type { FetchedPage } from '../meta/resolve';

import { prepareDb } from '../db';
import { MAX_TAG_FAILURES } from '../db/sql';
import { ModelError } from './model';
import { createTagQueue, TAG_VERSION, type TagModel } from './queue';

jest.mock('expo-sqlite', () => ({}));
jest.mock('../meta/thumbnails', () => ({ deleteThumbnail: jest.fn() }));

/** A real SQLite (node:sqlite) behind the few methods of expo-sqlite that the queue uses. */
async function openDb() {
  const raw = new DatabaseSync(':memory:');
  const db = {
    execAsync: async (sql: string) => raw.exec(sql),
    getAllAsync: async (sql: string, params: unknown[] = []) => raw.prepare(sql).all(...(params as never[])),
    runAsync: async (sql: string, ...params: unknown[]) => raw.prepare(sql).run(...(params as never[])),
  };
  await prepareDb(db as never);
  return { raw, db: db as never };
}

type Raw = DatabaseSync;
function add(raw: Raw, id: string, savedAt: number, fields: Record<string, unknown> = {}) {
  const row: Record<string, string> = { title: `Title ${id}`, status: 'ok', description: '', firstParagraph: 'A paragraph.', ...(fields as Record<string, string>) };
  raw
    .prepare(
      `INSERT INTO items (id, url, normalized_url, text, platform, domain, saved_at, title, description, status, first_paragraph)
       VALUES (?, ?, ?, '', 'web', 'a.test', ?, ?, ?, ?, ?)`,
    )
    .run(id, `https://a.test/${id}`, `https://a.test/${id}`, savedAt, row.title, row.description, row.status, row.firstParagraph);
}
const state = (raw: Raw, id: string) =>
  raw.prepare('SELECT topic, tag_names, tag_status, tag_version, tag_failures FROM items WHERE id = ?').get(id) as {
    topic: string; tag_names: string; tag_status: string; tag_version: number; tag_failures: number;
  };

/** A model that answers with a topic and the item's own title as the name, and records what it was asked. */
function mockModel(overrides: Partial<TagModel> = {}) {
  const asked: string[] = [];
  const model: TagModel = {
    availability: async () => ({ state: 'available', reason: '' }),
    query: async (material) => {
      asked.push(material.title);
      return { topic: '料理・グルメ', names: [{ name: material.title, kind: 'work' }] };
    },
    ...overrides,
  };
  return { model, asked };
}

let warn: jest.SpyInstance;
beforeEach(() => {
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('tag queue', () => {
  it('tags the pending items newest first, one at a time, and reports after each', async () => {
    const { raw, db } = await openDb();
    add(raw, 'old', 1);
    add(raw, 'new', 3);
    add(raw, 'mid', 2);
    let busy = 0;
    let overlap = false;
    const { model } = mockModel({
      query: async (m) => {
        busy += 1;
        overlap ||= busy > 1;
        await Promise.resolve();
        busy -= 1;
        return { topic: '音楽', names: [{ name: m.title, kind: 'work' }] };
      },
    });
    const onUpdated = jest.fn();
    await createTagQueue({ db, model, onUpdated }).start();
    expect(onUpdated).toHaveBeenCalledTimes(3);
    expect(overlap).toBe(false);
    for (const id of ['old', 'mid', 'new']) {
      expect(state(raw, id)).toMatchObject({ topic: '音楽', tag_names: JSON.stringify([`Title ${id}`]), tag_status: 'done', tag_version: TAG_VERSION });
    }
  });

  it('asks in newest-first order', async () => {
    const { raw, db } = await openDb();
    add(raw, 'a', 1);
    add(raw, 'c', 3);
    add(raw, 'b', 2);
    const { model, asked } = mockModel();
    await createTagQueue({ db, model, onUpdated: jest.fn() }).start();
    expect(asked).toEqual(['Title c', 'Title b', 'Title a']);
  });

  it('continues where it stopped and never asks about the same item twice', async () => {
    const { raw, db } = await openDb();
    ['a', 'b', 'c', 'd'].forEach((id, i) => add(raw, id, i + 1));
    const first = mockModel();
    const queue = createTagQueue({ db, model: first.model, onUpdated: () => queue.stop() });
    await queue.start();
    expect(first.asked).toEqual(['Title d']);
    // The app was closed and opened again: a new queue on the same DB.
    const second = mockModel();
    await createTagQueue({ db, model: second.model, onUpdated: jest.fn() }).start();
    expect(second.asked).toEqual(['Title c', 'Title b', 'Title a']);
    const third = mockModel();
    await createTagQueue({ db, model: third.model, onUpdated: jest.fn() }).start();
    expect(third.asked).toEqual([]);
  });

  it('does not start an item after the app leaves the foreground', async () => {
    const { raw, db } = await openDb();
    add(raw, 'a', 1);
    add(raw, 'b', 2);
    const { model, asked } = mockModel();
    const queue = createTagQueue({ db, model, onUpdated: jest.fn() });
    const running = queue.start();
    queue.stop();
    await running;
    expect(asked.length).toBeLessThanOrEqual(1);
    expect(raw.prepare("SELECT count(*) AS n FROM items WHERE tag_status = 'pending'").get()).toEqual({ n: 2 - asked.length });
  });

  it('a second start while running shares the run (no double processing)', async () => {
    const { raw, db } = await openDb();
    add(raw, 'a', 1);
    add(raw, 'b', 2);
    const { model, asked } = mockModel();
    const queue = createTagQueue({ db, model, onUpdated: jest.fn() });
    await Promise.all([queue.start(), queue.start()]);
    expect(asked).toEqual(['Title b', 'Title a']);
  });

  it('keeps a failing item from stopping the others, and gives up after 3 failures', async () => {
    const { raw, db } = await openDb();
    add(raw, 'bad', 3);
    add(raw, 'good', 1);
    let badAsked = 0;
    const { model } = mockModel({
      query: async (m) => {
        if (m.title === 'Title bad') {
          badAsked += 1;
          throw new ModelError('refused', 'no');
        }
        return { topic: '音楽', names: [] };
      },
    });
    // One failure per run: the item is not retried within the run, and the item after it is still tagged.
    await createTagQueue({ db, model, onUpdated: jest.fn() }).start();
    expect(badAsked).toBe(1);
    expect(state(raw, 'bad')).toMatchObject({ tag_status: 'pending', tag_failures: 1 });
    expect(state(raw, 'good').tag_status).toBe('done');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('tagging failed (1)'));
    for (let i = 1; i < MAX_TAG_FAILURES; i += 1) await createTagQueue({ db, model, onUpdated: jest.fn() }).start();
    expect(state(raw, 'bad')).toMatchObject({ tag_status: 'failed', tag_failures: MAX_TAG_FAILURES, tag_version: TAG_VERSION });
    await createTagQueue({ db, model, onUpdated: jest.fn() }).start();
    expect(badAsked).toBe(MAX_TAG_FAILURES);
  });

  describe('a model timeout', () => {
    async function setup() {
      const { raw, db } = await openDb();
      add(raw, 'slow', 3);
      add(raw, 'next', 1);
      let slowAsked = 0;
      let hang = true;
      const asked: string[] = [];
      const { model } = mockModel({
        query: async (m) => {
          asked.push(m.title);
          if (m.title === 'Title slow' && hang) {
            slowAsked += 1;
            throw new ModelError('timeout', 'the model did not answer within 60 s');
          }
          return { topic: '音楽', names: [] };
        },
      });
      return { raw, db, model, asked, slowAsked: () => slowAsked, recover: () => (hang = false) };
    }

    it('ends the pass: no further model call, and the timeout counts as one attempt', async () => {
      const { raw, db, model, asked, slowAsked } = await setup();
      const onUpdated = jest.fn();
      const queue = createTagQueue({ db, model, onUpdated });
      await queue.start();
      expect(asked).toEqual(['Title slow']);
      expect(state(raw, 'slow')).toMatchObject({ tag_status: 'pending', tag_failures: 1, tag_version: TAG_VERSION });
      expect(state(raw, 'next').tag_status).toBe('pending');
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('tagging paused (1)'));
      // The screen reloading after the timeout does not start another model call.
      await queue.start();
      expect(asked).toEqual(['Title slow']);
      expect(slowAsked()).toBe(1);
    });

    it('tells the screen at once, before the pass ends', async () => {
      const { db, model } = await setup();
      const order: string[] = [];
      const queue = createTagQueue({ db, model, onUpdated: jest.fn(), onStalled: () => order.push('stalled') });
      const run = queue.start().then(() => order.push('ended'));
      await run;
      expect(order).toEqual(['stalled', 'ended']);
    });

    it('resumes at the next foreground start', async () => {
      const { raw, db, model, asked, recover } = await setup();
      const queue = createTagQueue({ db, model, onUpdated: jest.fn() });
      await queue.start();
      queue.stop();
      recover();
      await queue.start();
      expect(asked).toEqual(['Title slow', 'Title slow', 'Title next']);
      expect(state(raw, 'slow')).toMatchObject({ tag_status: 'done', tag_failures: 1 });
      expect(state(raw, 'next').tag_status).toBe('done');
    });

    it('gives up an item that times out in three sessions, so the cards after it are tagged', async () => {
      const { raw, db, model, asked } = await setup();
      for (let session = 1; session <= MAX_TAG_FAILURES; session += 1) {
        const queue = createTagQueue({ db, model, onUpdated: jest.fn() });
        await queue.start();
        queue.stop();
        expect(state(raw, 'slow')).toMatchObject({ tag_failures: session, tag_status: session < MAX_TAG_FAILURES ? 'pending' : 'failed' });
        expect(state(raw, 'next').tag_status).toBe('pending');
      }
      expect(asked).toEqual(['Title slow', 'Title slow', 'Title slow']);
      const queue = createTagQueue({ db, model, onUpdated: jest.fn() });
      await queue.start();
      expect(asked).toEqual(['Title slow', 'Title slow', 'Title slow', 'Title next']);
      expect(state(raw, 'next').tag_status).toBe('done');
      expect(state(raw, 'slow').tag_status).toBe('failed');
    });
  });

  it('counts an answer whose topic is not on the list as a failure', async () => {
    const { raw, db } = await openDb();
    add(raw, 'a', 1);
    const { model } = mockModel({ query: async () => ({ topic: 'nope', names: [] }) });
    await createTagQueue({ db, model, onUpdated: jest.fn() }).start();
    expect(state(raw, 'a')).toMatchObject({ tag_status: 'pending', tag_failures: 1 });
  });

  it('marks items without any material as skipped, without asking', async () => {
    const { raw, db } = await openDb();
    add(raw, 'empty', 1, { title: '', status: 'failed', firstParagraph: '' });
    const { model, asked } = mockModel();
    await createTagQueue({ db, model, onUpdated: jest.fn() }).start();
    expect(asked).toEqual([]);
    expect(state(raw, 'empty')).toMatchObject({ tag_status: 'skipped', topic: '', tag_version: TAG_VERSION });
  });

  it('leaves items whose page is not fetched yet', async () => {
    const { raw, db } = await openDb();
    add(raw, 'p', 1, { status: 'pending' });
    add(raw, 'r', 2, { status: 'retry' });
    const { model, asked } = mockModel();
    await createTagQueue({ db, model, onUpdated: jest.fn() }).start();
    expect(asked).toEqual([]);
    expect(state(raw, 'p').tag_status).toBe('pending');
  });

  it('does nothing when the model is not available', async () => {
    const { raw, db } = await openDb();
    add(raw, 'a', 1);
    for (const s of ['preparing', 'off', 'unsupported'] as const) {
      const { model, asked } = mockModel({ availability: async () => ({ state: s, reason: '' }) });
      await createTagQueue({ db, model, onUpdated: jest.fn() }).start();
      expect(asked).toEqual([]);
    }
    expect(state(raw, 'a').tag_status).toBe('pending');
  });

  it('ends the run, without counting a failure, when the model becomes unavailable', async () => {
    const { raw, db } = await openDb();
    add(raw, 'a', 1);
    add(raw, 'b', 2);
    const { model } = mockModel({ query: async () => { throw new ModelError('unavailable', 'gone'); } });
    await createTagQueue({ db, model, onUpdated: jest.fn() }).start();
    expect(state(raw, 'b')).toMatchObject({ tag_status: 'pending', tag_failures: 0 });
    expect(state(raw, 'a').tag_status).toBe('pending');
  });

  it('puts older items back to pending when the version rises, and only those', async () => {
    const { raw, db } = await openDb();
    add(raw, 'old', 1);
    add(raw, 'current', 2);
    add(raw, 'gaveUp', 3);
    raw.exec(`UPDATE items SET topic = '音楽', tag_status = 'done', tag_version = ${TAG_VERSION - 1} WHERE id = 'old';
      UPDATE items SET topic = '音楽', tag_status = 'done', tag_version = ${TAG_VERSION} WHERE id = 'current';
      UPDATE items SET tag_status = 'failed', tag_failures = 3, tag_version = ${TAG_VERSION - 1} WHERE id = 'gaveUp'`);
    const { model, asked } = mockModel();
    await createTagQueue({ db, model, onUpdated: jest.fn() }).start();
    expect(asked.sort()).toEqual(['Title gaveUp', 'Title old']);
    expect(state(raw, 'gaveUp')).toMatchObject({ tag_status: 'done', tag_failures: 0 });
    expect(state(raw, 'current').tag_names).toBe('[]');
  });
});

describe('material backfill', () => {
  const OLD_ITEMS = `CREATE TABLE items (
    id TEXT PRIMARY KEY NOT NULL, url TEXT NOT NULL, normalized_url TEXT NOT NULL UNIQUE, text TEXT NOT NULL, platform TEXT NOT NULL,
    domain TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', author TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
    thumbnail TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', saved_at INTEGER NOT NULL)`;

  const PAGE = `<html><head><meta name="keywords" content="Mars, rover"></head><body><article><p>${'The rover landed on Mars and sent back its first pictures of the red surface. '.repeat(2)}</p></article></body></html>`;

  /** A DB made by the old schema (no material columns) that `prepareDb` brings up to date. */
  async function openOldDb() {
    const raw = new DatabaseSync(':memory:');
    raw.exec(OLD_ITEMS);
    const insert = raw.prepare(
      "INSERT INTO items (id, url, normalized_url, text, platform, domain, title, description, thumbnail, status, saved_at) VALUES (?, ?, ?, '', ?, 'a.test', ?, ?, ?, ?, ?)",
    );
    insert.run('web', 'https://a.test/web', 'https://a.test/web', 'web', 'Mars rover', 'About the rover', 'web.jpg', 'ok', 3);
    insert.run('video', 'https://www.youtube.com/watch?v=v', 'https://youtube.com/watch?v=v', 'youtube', 'Rover video', '', 'video.jpg', 'ok', 2);
    insert.run('post', 'https://x.com/a/status/1', 'https://x.com/a/status/1', 'x', 'A post #space', '', 'post.jpg', 'ok', 1);
    const db = {
      execAsync: async (sql: string) => raw.exec(sql),
      getAllAsync: async (sql: string, params: unknown[] = []) => raw.prepare(sql).all(...(params as never[])),
      runAsync: async (sql: string, ...params: unknown[]) => raw.prepare(sql).run(...(params as never[])),
    };
    await prepareDb(db as never);
    raw.exec("INSERT INTO items_fts (items_fts) VALUES ('rebuild')"); // the old rows were inserted before the search index existed
    return { raw, db: db as never };
  }

  const ok = (text: string): FetchedPage => ({ status: 200, text, url: 'https://a.test/' });
  const material = (raw: Raw, id: string) =>
    raw.prepare('SELECT first_paragraph, page_tags, hashtags, thumbnail FROM items WHERE id = ?').get(id) as {
      first_paragraph: string; page_tags: string; hashtags: string; thumbnail: string;
    };

  it('fetches only the page HTML of an old item, saves the material, then tags it; thumbnails stay as they are', async () => {
    const { raw, db } = await openOldDb();
    const before = raw.prepare('SELECT id, thumbnail FROM items ORDER BY id').all();
    const requested: string[] = [];
    const saveThumbnail = jest.fn();
    const io = () => ({
      get: async (url: string, kind: string) => {
        requested.push(`${kind} ${url}`);
        return ok(PAGE);
      },
      saveThumbnail,
    });
    const seen: { title: string; paragraph: string; tags: string[]; hashtags: string[] }[] = [];
    const { model } = mockModel({
      query: async (m) => {
        seen.push({ title: m.title, paragraph: m.firstParagraph, tags: m.pageTags, hashtags: m.hashtags });
        return { topic: '音楽', names: [] };
      },
    });
    await createTagQueue({ db, model, io, onUpdated: jest.fn() }).start();

    // Only the web page and the YouTube watch page are fetched, as HTML; the X post is tagged from its own text.
    expect(requested.sort()).toEqual(['html https://a.test/web', 'html https://www.youtube.com/watch?v=v']);
    expect(saveThumbnail).not.toHaveBeenCalled();
    expect(raw.prepare('SELECT id, thumbnail FROM items ORDER BY id').all()).toEqual(before);

    expect(seen.find((s) => s.title === 'Mars rover')).toMatchObject({ tags: ['Mars', 'rover'], paragraph: expect.stringContaining('The rover landed on Mars') });
    expect(seen.find((s) => s.title === 'Rover video')).toMatchObject({ paragraph: '', tags: ['Mars', 'rover'] });
    expect(seen.find((s) => s.title === 'A post #space')).toMatchObject({ paragraph: '', tags: [] });
    expect(material(raw, 'web')).toMatchObject({ page_tags: '["Mars","rover"]', thumbnail: 'web.jpg' });
    for (const id of ['web', 'video', 'post']) expect(state(raw, id)).toMatchObject({ tag_status: 'done', topic: '音楽' });
  });

  it('retries a network failure at the next launch, without counting a tagging failure', async () => {
    const { raw, db } = await openOldDb();
    let offline = true;
    const io = () => ({
      get: async () => {
        if (offline) throw new Error('offline');
        return ok(PAGE);
      },
    });
    const { model } = mockModel();
    const onStalled = jest.fn();
    await createTagQueue({ db, model, io, onUpdated: jest.fn(), onStalled }).start();
    expect(onStalled).toHaveBeenCalledTimes(2);
    expect(state(raw, 'web')).toMatchObject({ tag_status: 'pending', tag_failures: 0 });
    expect(state(raw, 'video')).toMatchObject({ tag_status: 'pending', tag_failures: 0 });
    expect(state(raw, 'post')).toMatchObject({ tag_status: 'done' });
    expect(material(raw, 'web').first_paragraph).toBe('');

    offline = false; // the next launch
    await createTagQueue({ db, model, io, onUpdated: jest.fn() }).start();
    expect(state(raw, 'web')).toMatchObject({ tag_status: 'done' });
    expect(material(raw, 'web').first_paragraph).toContain('The rover landed');
  });

  it('tags an item whose page cannot be used from the title and description it already has', async () => {
    const { raw, db } = await openOldDb();
    const io = () => ({
      get: async () => {
        throw new ContentError('wrong type');
      },
    });
    const { model, asked } = mockModel();
    await createTagQueue({ db, model, io, onUpdated: jest.fn() }).start();
    expect(asked.sort()).toEqual(['A post #space', 'Mars rover', 'Rover video']);
    expect(state(raw, 'web')).toMatchObject({ tag_status: 'done' });
    expect(material(raw, 'web')).toMatchObject({ first_paragraph: '', page_tags: '[]' });
  });

  it('does not fetch an item that already has material, or one still waiting for its first fetch', async () => {
    const { raw, db } = await openOldDb();
    raw.exec("UPDATE items SET first_paragraph = 'Already here.' WHERE id = 'web'");
    raw.exec("UPDATE items SET status = 'retry' WHERE id = 'video'");
    const get = jest.fn(async () => ok(PAGE));
    const { model } = mockModel();
    await createTagQueue({ db, model, io: () => ({ get }), onUpdated: jest.fn() }).start();
    expect(get).not.toHaveBeenCalled();
    expect(state(raw, 'web')).toMatchObject({ tag_status: 'done' });
    expect(state(raw, 'video')).toMatchObject({ tag_status: 'pending' });
  });
});
