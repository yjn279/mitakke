/**
 * The on-device model (Apple Foundation Models), through the local native module `FmTagger`.
 * It returns the model's raw answer; `checkTagging` (check.ts) decides what is saved.
 * Without the module (Expo Go, Android) or below iOS 26 the model is "unsupported". Nothing falls back silently.
 */
import { requireOptionalNativeModule } from 'expo';

import type { RawTagging, TagMaterial } from './check';

/** available: usable now. preparing: the model is still downloading. off: Apple Intelligence is switched off. unsupported: this device or OS cannot. */
export type ModelState = 'available' | 'preparing' | 'off' | 'unsupported';

export interface ModelAvailability {
  state: ModelState;
  /** The system's reason when the state is not `available`; empty otherwise. */
  reason: string;
}

/** A fixed topic: its name (saved) and what it covers (shown to the model only). */
export interface TopicDef {
  name: string;
  hint: string;
}

export type ModelErrorCode = 'unavailable' | 'refused' | 'timeout' | 'failed';

/** `refused`: the model declined the page, also after the retry. `unavailable`: the model cannot be used now. `timeout`: no answer within 60 s (the native call may still be running). `failed`: anything else. */
export class ModelError extends Error {
  readonly code: ModelErrorCode;
  constructor(code: ModelErrorCode, message: string) {
    super(message);
    this.name = 'ModelError';
    this.code = code;
  }
}

type NativeTag =
  | { status: 'ok'; topic: string; names: { name: string; kind: string }[]; retried: boolean }
  | { status: 'refused' | 'unavailable' | 'timeout'; reason: string; retried: boolean };

interface NativeModule {
  availability(): Promise<ModelAvailability>;
  tag(
    title: string,
    description: string,
    firstParagraph: string,
    pageTags: string[],
    hashtags: string[],
    topics: string[],
    guide: string,
  ): Promise<NativeTag>;
}

const STATES: readonly ModelState[] = ['available', 'preparing', 'off', 'unsupported'];

function nativeModule(): NativeModule | null {
  return requireOptionalNativeModule<NativeModule>('FmTagger');
}

/** What the model is told about each topic. */
export function topicGuide(topics: readonly TopicDef[]): string {
  return '大分類の目安（ページが主に何を扱うかで選ぶ）:\n' + topics.map((t) => `${t.name}=${t.hint}`).join('\n');
}

export async function getModelAvailability(): Promise<ModelAvailability> {
  const native = nativeModule();
  if (native === null) return { state: 'unsupported', reason: 'native module missing' };
  const value = await native.availability();
  if (!STATES.includes(value.state)) throw new ModelError('failed', `unknown availability state: ${String(value.state)}`);
  return { state: value.state, reason: value.reason };
}

/** Asks the model for one topic and up to 3 names. Throws ModelError. The result is raw: run it through `checkTagging`. */
export async function queryTagging(material: TagMaterial, topics: readonly TopicDef[]): Promise<RawTagging> {
  const native = nativeModule();
  if (native === null) throw new ModelError('unavailable', 'native module missing');
  let answer: NativeTag;
  try {
    answer = await native.tag(
      material.title,
      material.description,
      material.firstParagraph,
      material.pageTags,
      material.hashtags,
      topics.map((t) => t.name),
      topicGuide(topics),
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    throw new ModelError('failed', message);
  }
  if (answer.status !== 'ok') throw new ModelError(answer.status, answer.reason);
  return { topic: answer.topic, names: answer.names };
}
