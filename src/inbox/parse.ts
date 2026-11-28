export type InboxEntry = {
  id: string;
  url: string;
  text: string | null;
  /** Unix milliseconds */
  savedAt: number;
};

/** Why validation failed. The display text lives in i18n. */
export type InboxError =
  | 'jsonSyntax'
  | 'notObject'
  | 'idInvalid'
  | 'urlMissing'
  | 'urlUnreadable'
  | 'urlNotHttp'
  | 'urlNoHost'
  | 'textInvalid'
  | 'savedAtFormat'
  | 'savedAtUnreadable';

export type ParseResult =
  | { ok: true; entry: InboxEntry }
  | { ok: false; error: InboxError; detail?: string };

const FILE_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.json$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ISO_8601_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

/** Whether the name is an import target (`<UUID>.json`). Temporary files being written are excluded. */
export function isInboxFileName(name: string): boolean {
  return FILE_NAME.test(name);
}

function fail(error: InboxError, detail?: string): ParseResult {
  return detail === undefined ? { ok: false, error } : { ok: false, error, detail };
}

/** Validates the content of an inbox file. Invalid content returns the reason; defaults never fill in. */
export function parseInboxEntry(source: string): ParseResult {
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch (e) {
    return fail('jsonSyntax', e instanceof Error ? e.message : String(e));
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return fail('notObject');
  }
  const { id, url, text, savedAt } = value as Record<string, unknown>;

  if (typeof id !== 'string' || !UUID.test(id)) return fail('idInvalid');

  if (typeof url !== 'string') return fail('urlMissing');
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return fail('urlUnreadable');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return fail('urlNotHttp');
  }
  if (parsed.hostname === '') return fail('urlNoHost');

  if (text !== null && typeof text !== 'string') return fail('textInvalid');

  if (typeof savedAt !== 'string' || !ISO_8601_UTC.test(savedAt)) {
    return fail('savedAtFormat');
  }
  const savedAtMs = Date.parse(savedAt);
  if (Number.isNaN(savedAtMs)) return fail('savedAtUnreadable');

  return { ok: true, entry: { id, url, text, savedAt: savedAtMs } };
}

/** The entries oldest first (a new array), so that the newest share of the same URL is saved last. */
export function oldestFirst<T extends { entry: InboxEntry }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.entry.savedAt - b.entry.savedAt);
}
