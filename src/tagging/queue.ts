/**
 * The background tagging queue. While the app is in the foreground it takes the untagged items newest first, one at a
 * time: ask the model, check the answer, save it, and tell the screen. The state of every item is in the DB, so a run
 * that stopped (the app was closed) continues where it was, and no item is tagged twice.
 * Not for the share extension (it does nothing here).
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { recordTagFailure, resetOldTags, saveMaterials, saveTags, untaggedItems, type UntaggedItem } from '../db';
import { withTimeout } from '../meta/async';
import { backfillMaterial, hasPageMaterial } from '../meta/backfill';
import { TransientError } from '../meta/errors';
import { FETCH_TIMEOUT_MS } from '../meta/limits';
import { hashtagsIn } from '../meta/material';
import type { MetaIo } from '../meta/resolve';
import { ioFor } from '../meta/run';
import { checkTagging, type CheckedTagging, type RawTagging, type TagMaterial } from './check';
import { getModelAvailability, ModelError, queryTagging, type ModelAvailability, type TopicDef } from './model';
import { TOPICS } from './topics';

/** Version of the tagging rules (the list, the prompt, the checks). Raise it to tag the older items again. */
export const TAG_VERSION = 2;

export interface TagModel {
  availability(): Promise<ModelAvailability>;
  query(material: TagMaterial, topics: readonly TopicDef[]): Promise<RawTagging>;
}

/** What the internal (lab) build records about each item of a session. The store build passes none. */
export interface TagDiag {
  begin(id: string, title: string): void;
  /** The material backfill took `ms`; `error` is set when it failed. */
  backfill(id: string, ms: number, error?: unknown): void;
  /** One model call took `ms`: its raw answer and the checked result, or `error`. */
  call(id: string, ms: number, outcome: { raw: RawTagging; checked: CheckedTagging } | { error: unknown }): void;
  /** Where the item ended in this run; `error` is the failure that ended it, if any. */
  end(id: string, state: 'done' | 'skipped' | 'failed' | 'pending', error?: unknown): void;
}

const deviceModel: TagModel = { availability: getModelAvailability, query: queryTagging };

export interface TagQueue {
  /** Starts (or continues) tagging. Resolves when nothing is left to do, the app left the foreground, or the model cannot be used. */
  start(): Promise<void>;
  /** The app left the foreground: no new item is started. The one in progress is finished and saved. Also lets a run that ended on a timeout start again. */
  stop(): void;
}

export interface TagQueueOptions {
  db: SQLiteDatabase;
  /** Called after each item is saved. */
  onUpdated: () => void;
  /** Called at once when an item is left waiting in this run (its page could not be fetched, or the model timed out). */
  onStalled?: () => void;
  model?: TagModel;
  /** The requests of the material backfill (only `get` is used; a thumbnail is never fetched). */
  io?: (id: string, signal: AbortSignal) => Pick<MetaIo, 'get'>;
  topics?: readonly TopicDef[];
  diag?: TagDiag;
  /** Awaited once per run, before the first item is taken (the internal build puts failed and skipped items back to waiting). */
  beforeRun?: () => Promise<void>;
}

const strings = (json: string): string[] => JSON.parse(json) as string[];

function materialOf(item: UntaggedItem): TagMaterial {
  return {
    title: item.title,
    description: item.description,
    firstParagraph: item.first_paragraph,
    pageTags: strings(item.page_tags),
    hashtags: strings(item.hashtags),
  };
}

/** Saved before the material was kept: fetched successfully, from a source with page material, and nothing of it saved yet. */
const needsBackfill = (item: UntaggedItem) =>
  item.status === 'ok' && hasPageMaterial(item.platform) && item.first_paragraph === '' && strings(item.page_tags).length === 0;

const hasMaterial = (m: TagMaterial) =>
  m.title !== '' || m.description !== '' || m.firstParagraph !== '' || m.pageTags.length > 0 || m.hashtags.length > 0;

export function createTagQueue({ db, onUpdated, onStalled = () => {}, model = deviceModel, io = ioFor, topics = TOPICS, diag, beforeRun }: TagQueueOptions): TagQueue {
  let running: Promise<void> | null = null;
  let active = false;
  /** The model timed out: no model call is made again until the app has left the foreground. */
  let halted = false;

  /** Tags one item. Returns false when the model cannot be used now (the run ends), true otherwise. */
  async function tagOne(item: UntaggedItem, failedNow: Set<string>): Promise<boolean> {
    diag?.begin(item.id, item.title);
    try {
      let current = item;
      if (needsBackfill(item)) {
        // The page's HTML only. The material is saved before tagging; an unusable page leaves the title and description as they are.
        const started = performance.now();
        let page;
        try {
          page = await withTimeout(FETCH_TIMEOUT_MS, (signal) => backfillMaterial(item.url, item.platform, io(item.id, signal)));
        } catch (e) {
          diag?.backfill(item.id, performance.now() - started, e);
          throw e;
        }
        diag?.backfill(item.id, performance.now() - started);
        const saved = { ...page, hashtags: hashtagsIn(item.title, item.description) };
        await saveMaterials(db, item.id, saved);
        current = { ...item, first_paragraph: page.firstParagraph, page_tags: JSON.stringify(page.pageTags), hashtags: JSON.stringify(saved.hashtags) };
      }
      const material = materialOf(current);
      if (!hasMaterial(material)) {
        await saveTags(db, item.id, { topic: '', names: [], status: 'skipped', version: TAG_VERSION });
        diag?.end(item.id, 'skipped');
        return true;
      }
      const started = performance.now();
      let raw: RawTagging;
      try {
        raw = await model.query(material, topics);
      } catch (e) {
        diag?.call(item.id, performance.now() - started, { error: e });
        throw e;
      }
      const checked = checkTagging(raw, material, topics.map((t) => t.name));
      diag?.call(item.id, performance.now() - started, { raw, checked });
      if (checked.topic === null) throw new ModelError('failed', 'the topic is not on the fixed list');
      await saveTags(db, item.id, { topic: checked.topic, names: checked.names, status: 'done', version: TAG_VERSION });
      diag?.end(item.id, 'done');
      return true;
    } catch (e) {
      if (e instanceof ModelError && e.code === 'timeout') {
        // The native call may still be running and a new call would queue behind it, so the pass ends. The timeout counts
        // as one attempt: an item that always times out is given up after three sessions and no longer halts the cards after it.
        const result = await recordTagFailure(db, item.id, TAG_VERSION);
        const count = result ? `${result.failures}${result.status === 'failed' ? ', given up' : ''}` : 'item gone';
        console.warn(`tagging paused (${count}): ${item.id}: ${e.message}`);
        diag?.end(item.id, result?.status === 'failed' ? 'failed' : 'pending', e);
        halted = true;
        onStalled();
        return false;
      }
      if (e instanceof ModelError && e.code === 'unavailable') {
        console.warn(`tagging stopped: ${e.message}`);
        diag?.end(item.id, 'pending', e);
        return false;
      }
      failedNow.add(item.id);
      if (e instanceof TransientError) {
        // The network stopped the backfill: not a tagging failure. The item is tried again at the next launch.
        console.warn(`tagging waits for the page: ${item.url}: ${e.message}`);
        diag?.end(item.id, 'pending', e);
        onStalled();
        return true;
      }
      const result = await recordTagFailure(db, item.id, TAG_VERSION);
      const count = result ? `${result.failures}${result.status === 'failed' ? ', given up' : ''}` : 'item gone';
      console.warn(`tagging failed (${count}): ${item.id}: ${e instanceof Error ? e.message : String(e)}`);
      diag?.end(item.id, result?.status === 'failed' ? 'failed' : 'pending', e);
      return true;
    }
  }

  async function run(): Promise<void> {
    if ((await model.availability()).state !== 'available') return;
    await beforeRun?.();
    await resetOldTags(db, TAG_VERSION);
    // An item that failed in this run is not tried again in it (the next foreground run counts the next failure).
    const failedNow = new Set<string>();
    while (active) {
      const next = (await untaggedItems(db, failedNow.size + 1)).find((item) => !failedNow.has(item.id));
      if (!next) return;
      if (!(await tagOne(next, failedNow))) return;
      onUpdated();
    }
  }

  return {
    start() {
      if (halted) return Promise.resolve();
      active = true;
      running ??= run().finally(() => {
        running = null;
      });
      return running;
    },
    stop() {
      active = false;
      halted = false;
    },
  };
}
