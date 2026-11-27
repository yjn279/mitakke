export type InboxEntry = {
  id: string;
  url: string;
  text: string | null;
  /** Unix ミリ秒 */
  savedAt: number;
};

export type ParseResult = { ok: true; entry: InboxEntry } | { ok: false; error: string };

const FILE_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.json$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ISO_8601_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

/** 取り込み対象のファイル名（`<UUID>.json`）か。書き込み途中の一時ファイルは対象外。 */
export function isInboxFileName(name: string): boolean {
  return FILE_NAME.test(name);
}

function fail(error: string): ParseResult {
  return { ok: false, error };
}

/** inbox のファイルの中身を検証する。正しくなければ理由を返し、既定値で補わない。 */
export function parseInboxEntry(source: string): ParseResult {
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch (e) {
    return fail(`JSON として読めません: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return fail('オブジェクトではありません');
  }
  const { id, url, text, savedAt } = value as Record<string, unknown>;

  if (typeof id !== 'string' || !UUID.test(id)) return fail('id が小文字の UUID ではありません');

  if (typeof url !== 'string') return fail('url がありません');
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return fail('url が URL として読めません');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return fail('url が http / https ではありません');
  }
  if (parsed.hostname === '') return fail('url にホストがありません');

  if (text !== null && typeof text !== 'string') return fail('text が文字列でも null でもありません');

  if (typeof savedAt !== 'string' || !ISO_8601_UTC.test(savedAt)) {
    return fail('savedAt が ISO 8601（UTC）ではありません');
  }
  const savedAtMs = Date.parse(savedAt);
  if (Number.isNaN(savedAtMs)) return fail('savedAt が日時として読めません');

  return { ok: true, entry: { id, url, text, savedAt: savedAtMs } };
}
