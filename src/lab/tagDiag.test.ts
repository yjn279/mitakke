import { DatabaseSync } from 'node:sqlite';

import { prepareDb } from '../db';
import { ModelError } from '../tagging/model';
import { createTagQueue, type TagModel } from '../tagging/queue';
import { clearTagDiag, getTagDiag, queueHooks, setAvailability } from './tagDiag';

jest.mock('expo-sqlite', () => ({}));
jest.mock('../meta/thumbnails', () => ({ deleteThumbnail: jest.fn() }));

let mockReal: unknown;
jest.mock('../db', () => ({ ...jest.requireActual('../db'), getRealDb: async () => mockReal }));

async function openDb() {
  const raw = new DatabaseSync(':memory:');
  const db = {
    execAsync: async (sql: string) => raw.exec(sql),
    getAllAsync: async (sql: string, params: unknown[] = []) => raw.prepare(sql).all(...(params as never[])),
    runAsync: async (sql: string, ...params: unknown[]) => raw.prepare(sql).run(...(params as never[])),
  };
  await prepareDb(db as never);
  mockReal = db;
  return { raw, db: db as never };
}
function add(raw: DatabaseSync, id: string, savedAt: number, fields: Record<string, string> = {}) {
  const row = { title: `Title ${id}`, status: 'ok', firstParagraph: 'A paragraph.', tag_status: 'pending', ...fields };
  raw
    .prepare(
      `INSERT INTO items (id, url, normalized_url, text, platform, domain, saved_at, title, description, status, first_paragraph, tag_status)
       VALUES (?, ?, ?, '', 'web', 'a.test', ?, ?, '', ?, ?, ?)`,
    )
    .run(id, `https://a.test/${id}`, `https://a.test/${id}`, savedAt, row.title, row.status, row.firstParagraph, row.tag_status);
}
const status = (raw: DatabaseSync, id: string) => (raw.prepare('SELECT tag_status AS s FROM items WHERE id = ?').get(id) as { s: string }).s;

beforeEach(() => {
  clearTagDiag();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('tag diagnostics', () => {
  it('records the availability as reported', () => {
    setAvailability({ state: 'off', reason: 'Apple Intelligence is off' });
    expect(getTagDiag().availability).toBe('off: Apple Intelligence is off');
    setAvailability({ state: 'available', reason: '' });
    expect(getTagDiag().availability).toBe('available');
  });

  it('records each item: the call times, the check rejection, a timeout and the end state', async () => {
    const { raw, db } = await openDb();
    add(raw, 'good', 4);
    add(raw, 'rejected', 3);
    add(raw, 'empty', 2, { title: '', status: 'failed', firstParagraph: '' });
    add(raw, 'slow', 1);
    const model: TagModel = {
      availability: async () => ({ state: 'available', reason: '' }),
      query: async (m) => {
        if (m.title === 'Title good') return { topic: '音楽', names: [] };
        if (m.title === 'Title rejected') return { topic: 'nope', names: [] };
        throw new ModelError('timeout', 'the model did not answer within 60 s');
      },
    };
    await createTagQueue({ db, model, onUpdated: jest.fn(), ...queueHooks(db) }).start();
    const byId = Object.fromEntries(getTagDiag().cards.map((c) => [c.id, c]));
    expect(byId.good).toMatchObject({ end: 'done', failure: null, calls: [{ error: null }] });
    expect(byId.good.calls[0].ms).toEqual(expect.any(Number));
    expect(byId.rejected).toMatchObject({ end: 'pending' });
    expect(byId.rejected.calls[0].error).toBe('check: topic "nope" is not on the list');
    expect(byId.rejected.failure).toContain('the topic is not on the fixed list');
    expect(byId.empty).toMatchObject({ end: 'skipped', calls: [] });
    expect(byId.slow).toMatchObject({ end: 'pending', failure: 'timeout: the model did not answer within 60 s' });
    expect(byId.slow.calls[0].error).toBe('timeout: the model did not answer within 60 s');
  });

  it('puts failed and skipped items of the real data back to waiting once, and leaves other data alone', async () => {
    const { raw, db } = await openDb();
    add(raw, 'f', 3, { tag_status: 'failed' });
    add(raw, 's', 2, { tag_status: 'skipped' });
    add(raw, 'd', 1);
    raw.exec("UPDATE items SET topic = '音楽', tag_status = 'done' WHERE id = 'd'");
    const other = await openDb();
    add(other.raw, 'f', 1, { tag_status: 'failed' });
    mockReal = db;
    await queueHooks(other.db).beforeRun();
    expect(status(other.raw, 'f')).toBe('failed');
    await queueHooks(db).beforeRun();
    expect([status(raw, 'f'), status(raw, 's'), status(raw, 'd')]).toEqual(['pending', 'pending', 'done']);
    raw.exec("UPDATE items SET tag_status = 'failed' WHERE id = 'f'");
    await queueHooks(db).beforeRun();
    expect(status(raw, 'f')).toBe('failed');
  });
});
