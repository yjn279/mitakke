/**
 * The background tagging queue. While the app is in the foreground it takes the untagged items newest first, one at a
 * time: ask the model, check the answer, save it, and tell the screen. The state of every item is in the DB, so a run
 * that stopped (the app was closed) continues where it was, and no item is tagged twice.
 * Not for the share extension (it does nothing here).
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { recordTagFailure, resetOldTags, saveTags, untaggedItems, type UntaggedItem } from '../db';
import { checkTagging, type RawTagging, type TagMaterial } from './check';
import { getModelAvailability, ModelError, queryTagging, type ModelAvailability, type TopicDef } from './model';
import { TOPICS } from './topics';

/** Version of the tagging rules (the list, the prompt, the checks). Raise it to tag the older items again. */
export const TAG_VERSION = 1;

export interface TagModel {
  availability(): Promise<ModelAvailability>;
  query(material: TagMaterial, topics: readonly TopicDef[]): Promise<RawTagging>;
}

const deviceModel: TagModel = { availability: getModelAvailability, query: queryTagging };

export interface TagQueue {
  /** Starts (or continues) tagging. Resolves when nothing is left to do, the app left the foreground, or the model cannot be used. */
  start(): Promise<void>;
  /** The app left the foreground: no new item is started. The one in progress is finished and saved. */
  stop(): void;
}

export interface TagQueueOptions {
  db: SQLiteDatabase;
  /** Called after each item is saved. */
  onUpdated: () => void;
  model?: TagModel;
  topics?: readonly TopicDef[];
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

const hasMaterial = (m: TagMaterial) =>
  m.title !== '' || m.description !== '' || m.firstParagraph !== '' || m.pageTags.length > 0 || m.hashtags.length > 0;

export function createTagQueue({ db, onUpdated, model = deviceModel, topics = TOPICS }: TagQueueOptions): TagQueue {
  let running: Promise<void> | null = null;
  let active = false;

  /** Tags one item. Returns false when the model cannot be used now (the run ends), true otherwise. */
  async function tagOne(item: UntaggedItem, failedNow: Set<string>): Promise<boolean> {
    const material = materialOf(item);
    // The seam for the later backfill of old items' material: it comes here, before the query.
    if (!hasMaterial(material)) {
      await saveTags(db, item.id, { topic: '', names: [], status: 'skipped', version: TAG_VERSION });
      return true;
    }
    try {
      const checked = checkTagging(await model.query(material, topics), material, topics.map((t) => t.name));
      if (checked.topic === null) throw new ModelError('failed', 'the topic is not on the fixed list');
      await saveTags(db, item.id, { topic: checked.topic, names: checked.names, status: 'done', version: TAG_VERSION });
      return true;
    } catch (e) {
      if (e instanceof ModelError && e.code === 'unavailable') {
        console.warn(`tagging stopped: ${e.message}`);
        return false;
      }
      failedNow.add(item.id);
      const result = await recordTagFailure(db, item.id, TAG_VERSION);
      const count = result ? `${result.failures}${result.status === 'failed' ? ', given up' : ''}` : 'item gone';
      console.warn(`tagging failed (${count}): ${item.id}: ${e instanceof Error ? e.message : String(e)}`);
      return true;
    }
  }

  async function run(): Promise<void> {
    if ((await model.availability()).state !== 'available') return;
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
      active = true;
      running ??= run().finally(() => {
        running = null;
      });
      return running;
    },
    stop() {
      active = false;
    },
  };
}
