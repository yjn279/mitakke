/** Reads a response body within limits and decodes it (pure; works on any fetch Response). */

import { ContentError } from './errors';
import { MAX_BODY_BYTES } from './limits';

export type BodyKind = 'html' | 'json';

type Reader = { read(): Promise<{ done: boolean; value?: Uint8Array }>; cancel(): Promise<void> };

export type BodySource = {
  headers: { get(name: string): string | null };
  body: { getReader(): Reader } | null;
};

const MEDIA_TYPES: Record<BodyKind, RegExp> = {
  html: /^(?:text\/html|application\/xhtml\+xml)$/,
  json: /^application\/(?:[\w.-]+\+)?json$/,
};

const UTF8 = new Set(['utf-8', 'utf8', 'us-ascii', 'ascii']);

/** Reads at most maxBytes, then stops downloading. */
async function readLimited(body: BodySource['body'], maxBytes: number): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;
  const reader = body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    chunks.push(value);
    total += value.length;
    if (total > maxBytes) {
      truncated = true;
      await reader.cancel();
      break;
    }
  }
  const bytes = new Uint8Array(Math.min(total, maxBytes));
  let offset = 0;
  for (const chunk of chunks) {
    const part = chunk.subarray(0, bytes.length - offset);
    bytes.set(part, offset);
    offset += part.length;
  }
  return { bytes, truncated };
}

/** UTF-8 to text without relying on a global TextDecoder. Invalid sequences become U+FFFD. */
export function decodeUtf8(bytes: Uint8Array): string {
  const parts: string[] = [];
  let points: number[] = [];
  let i = 0;
  while (i < bytes.length) {
    const lead = bytes[i];
    let point = lead;
    let extra = 0;
    let min = 0;
    if (lead >= 0xc2 && lead < 0xe0) [extra, min, point] = [1, 0x80, lead & 0x1f];
    else if (lead >= 0xe0 && lead < 0xf0) [extra, min, point] = [2, 0x800, lead & 0x0f];
    else if (lead >= 0xf0 && lead < 0xf5) [extra, min, point] = [3, 0x10000, lead & 0x07];
    else if (lead >= 0x80) point = 0xfffd;
    let length = 1;
    if (extra > 0) {
      let valid = i + extra < bytes.length;
      for (let k = 1; valid && k <= extra; k++) {
        const next = bytes[i + k];
        if ((next & 0xc0) !== 0x80) valid = false;
        else point = (point << 6) | (next & 0x3f);
      }
      if (valid && point >= min && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff)) length = extra + 1;
      else point = 0xfffd;
    }
    points.push(point);
    i += length;
    if (points.length >= 4096) {
      parts.push(String.fromCodePoint(...points));
      points = [];
    }
  }
  parts.push(String.fromCodePoint(...points));
  return parts.join('');
}

/** Drops an incomplete UTF-8 character at the end (a cut-off body). */
function trimPartialUtf8(bytes: Uint8Array): Uint8Array {
  for (let back = 1; back <= Math.min(3, bytes.length); back++) {
    const byte = bytes[bytes.length - back];
    if ((byte & 0xc0) === 0x80) continue; // continuation byte: keep looking for its lead byte
    const needed = byte >= 0xf0 ? 4 : byte >= 0xe0 ? 3 : byte >= 0xc0 ? 2 : 1;
    return needed > back ? bytes.subarray(0, bytes.length - back) : bytes;
  }
  return bytes;
}

/** The charset from a Content-Type value, a BOM, or (HTML only) a `<meta>` tag near the top. Null when not declared. */
function declaredCharset(contentType: string, bytes: Uint8Array, kind: BodyKind): string | null {
  const header = /charset\s*=\s*"?([\w.:-]+)/i.exec(contentType)?.[1];
  if (header) return header.toLowerCase();
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return 'utf-8';
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) return 'utf-16';
  if (kind !== 'html') return null;
  let head = '';
  for (const byte of bytes.subarray(0, 4096)) head += String.fromCharCode(byte);
  return /<meta\b[^>]*?charset\s*=\s*["']?\s*([\w.:-]+)/i.exec(head)?.[1].toLowerCase() ?? null;
}

/**
 * The text of a body. Only UTF-8 (and ASCII) can be read, since no decoder for other charsets is available.
 * Any other declared charset, or bytes that are not UTF-8 without a declaration, are a ContentError, never a garbled value.
 */
export function decodeBody(bytes: Uint8Array, contentType: string, kind: BodyKind, truncated: boolean): string {
  const charset = declaredCharset(contentType, bytes, kind);
  if (charset !== null && !UTF8.has(charset)) throw new ContentError(`unsupported charset: ${charset}`);
  const text = decodeUtf8(truncated ? trimPartialUtf8(bytes) : bytes).replace(/^\uFEFF/, '');
  if (charset === null && text.includes('�')) throw new ContentError('not UTF-8 and no charset declared');
  return text;
}

/**
 * Checks Content-Type (html, or JSON for oEmbed) and Content-Length first, then reads the body up to the limit.
 * An HTML body over the limit is cut off (the metadata is at the top); a JSON body over the limit is a ContentError.
 */
export async function readBody(response: BodySource, kind: BodyKind, maxBytes = MAX_BODY_BYTES): Promise<string> {
  const contentType = response.headers.get('content-type') ?? '';
  const mediaType = contentType.split(';')[0].trim().toLowerCase();
  if (!MEDIA_TYPES[kind].test(mediaType)) {
    throw new ContentError(`unsupported content-type "${mediaType}" (expected ${kind})`);
  }
  const length = Number(response.headers.get('content-length'));
  if (kind === 'json' && length > maxBytes) throw new ContentError(`response too large: ${length} bytes`);
  const { bytes, truncated } = await readLimited(response.body, maxBytes);
  if (kind === 'json' && truncated) throw new ContentError(`response too large: over ${maxBytes} bytes`);
  return decodeBody(bytes, contentType, kind, truncated);
}
