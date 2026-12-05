/**
 * What the internal (lab) build records about on-device tagging in the current session: the model's availability and,
 * for each item the queue took, its backfill time, each model call's time, the errors, and where it ended.
 * Kept in memory only (nothing is saved). Plain data; the screen is `TagDiagPanel`.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { getRealDb } from '../db';
import type { CheckedTagging, RawTagging } from '../tagging/check';
import type { ModelAvailability } from '../tagging/model';
import type { TagDiag } from '../tagging/queue';

export type DiagEnd = 'done' | 'skipped' | 'failed' | 'pending';

export type DiagCard = {
  id: string;
  title: string;
  end: DiagEnd;
  /** Page backfill; null when this item needed none */
  backfillMs: number | null;
  backfillError: string | null;
  /** One entry per model call, with its error (a timeout or the check's rejection included) when it failed */
  calls: { ms: number; error: string | null }[];
  /** Why the item did not end `done`, when an error ended it */
  failure: string | null;
};

export type DiagSnapshot = {
  /** null until the model's availability was read */
  availability: string | null;
  cards: readonly DiagCard[];
};

export const DIAG_MARKER = 'Tagging diag';

let snapshot: DiagSnapshot = { availability: null, cards: [] };
const listeners = new Set<() => void>();

export const getTagDiag = () => snapshot;

export function subscribeTagDiag(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function set(next: DiagSnapshot) {
  snapshot = next;
  listeners.forEach((l) => l());
}

/** The error as `code: message` (a ModelError's code, or the error's name). */
export function describeError(e: unknown): string {
  if (e instanceof Error) {
    const code = (e as { code?: unknown }).code;
    return `${typeof code === 'string' ? code : e.name}: ${e.message}`;
  }
  return String(e);
}

/** The check's rejection of a model answer, or null when the answer was accepted. */
function rejection(raw: RawTagging, checked: CheckedTagging): string | null {
  if (checked.topic === null) return `check: topic "${raw.topic}" is not on the list`;
  return null;
}

const rounded = (ms: number) => Math.round(ms);

function update(id: string, change: (card: DiagCard) => DiagCard) {
  set({ ...snapshot, cards: snapshot.cards.map((card) => (card.id === id ? change(card) : card)) });
}

export function setAvailability(value: ModelAvailability | Error) {
  const text = value instanceof Error ? `error: ${value.message}` : value.state === 'available' ? 'available' : `${value.state}: ${value.reason || 'no reason given'}`;
  set({ ...snapshot, availability: text });
}

/** The queue's hooks. An item taken again in the session replaces its earlier record. */
export const recorder: TagDiag = {
  begin(id, title) {
    const card: DiagCard = { id, title, end: 'pending', backfillMs: null, backfillError: null, calls: [], failure: null };
    set({ ...snapshot, cards: [...snapshot.cards.filter((c) => c.id !== id), card] });
  },
  backfill(id, ms, error) {
    update(id, (card) => ({ ...card, backfillMs: rounded(ms), backfillError: error === undefined ? null : describeError(error) }));
  },
  call(id, ms, outcome) {
    const error = 'error' in outcome ? describeError(outcome.error) : rejection(outcome.raw, outcome.checked);
    update(id, (card) => ({ ...card, calls: [...card.calls, { ms: rounded(ms), error }] }));
  },
  end(id, state, error) {
    update(id, (card) => ({ ...card, end: state, failure: error === undefined ? null : describeError(error) }));
  },
};

const RESET_FOR_DIAG = "UPDATE items SET tag_status = 'pending', tag_failures = 0 WHERE tag_status IN ('failed', 'skipped')";

let reset = false;

/** Puts the failed and skipped items of the real data back to waiting, once per run of the app (test data is left alone). */
export async function resetFailedOnce(db: SQLiteDatabase): Promise<void> {
  if (reset || db !== (await getRealDb())) return;
  reset = true;
  await db.runAsync(RESET_FOR_DIAG);
}

/** The options that put the queue under diagnosis. */
export const queueHooks = (db: SQLiteDatabase) => ({ diag: recorder, beforeRun: () => resetFailedOnce(db) });

/** Test hook: forget the session. */
export function clearTagDiag() {
  reset = false;
  set({ availability: null, cards: [] });
}
