import { decodeBody, decodeUtf8, readBody, type BodySource } from './body';
import { ContentError } from './errors';

const encoder = new TextEncoder();

/** A response whose body arrives in chunks of `chunk` bytes. `cancelled` records whether reading stopped early. */
function respond(body: Uint8Array | string, headers: Record<string, string>, chunk = 4) {
  const bytes = typeof body === 'string' ? encoder.encode(body) : body;
  let position = 0;
  const state = { cancelled: false, read: 0 };
  const source: BodySource = {
    headers: { get: (name) => headers[name.toLowerCase()] ?? null },
    body: {
      getReader: () => ({
        async read() {
          if (position >= bytes.length) return { done: true };
          const value = bytes.subarray(position, position + chunk);
          position += chunk;
          state.read += value.length;
          return { done: false, value };
        },
        async cancel() {
          state.cancelled = true;
        },
      }),
    },
  };
  return { source, state };
}

const HTML = { 'content-type': 'text/html; charset=utf-8' };

describe('readBody', () => {
  it('reads HTML and JSON of the expected type', async () => {
    expect(await readBody(respond('<title>\u8a18\u61b6</title>', HTML).source, 'html')).toBe('<title>\u8a18\u61b6</title>');
    expect(await readBody(respond('{"a":1}', { 'content-type': 'application/json;charset=utf-8' }).source, 'json')).toBe('{"a":1}');
    expect(await readBody(respond('{}', { 'content-type': 'application/vnd.api+json' }).source, 'json')).toBe('{}');
    expect(await readBody(respond('<p>', { 'content-type': 'application/xhtml+xml' }).source, 'html')).toBe('<p>');
  });

  it('a type other than the expected one is a ContentError, before any body is read', async () => {
    for (const [type, kind] of [
      ['image/png', 'html'],
      ['application/pdf', 'html'],
      ['text/html', 'json'],
      ['application/json', 'html'],
      ['', 'html'],
    ] as const) {
      const { source, state } = respond('x', type ? { 'content-type': type } : {});
      await expect(readBody(source, kind)).rejects.toBeInstanceOf(ContentError);
      expect(state.read).toBe(0);
    }
  });

  it('stops reading at the limit; an HTML body is cut off, not failed', async () => {
    const { source, state } = respond('<title>Hi</title>' + 'x'.repeat(1000), HTML, 10);
    const text = await readBody(source, 'html', 30);
    expect(text).toHaveLength(30);
    expect(text.startsWith('<title>Hi</title>')).toBe(true);
    expect(state.cancelled).toBe(true);
    expect(state.read).toBeLessThanOrEqual(40);
  });

  it('a body exactly at the limit is whole and not cut', async () => {
    const { source, state } = respond('x'.repeat(30), HTML, 10);
    expect(await readBody(source, 'html', 30)).toHaveLength(30);
    expect(state.cancelled).toBe(false);
  });

  it('a JSON body over the limit is a ContentError, by Content-Length or by reading', async () => {
    const json = { 'content-type': 'application/json' };
    const declared = respond('{}', { ...json, 'content-length': '999' });
    await expect(readBody(declared.source, 'json', 100)).rejects.toBeInstanceOf(ContentError);
    expect(declared.state.read).toBe(0);
    await expect(readBody(respond(`{"a":"${'x'.repeat(200)}"}`, json).source, 'json', 100)).rejects.toBeInstanceOf(ContentError);
  });

  it('a cut in the middle of a character does not leave a broken character', async () => {
    const { source } = respond('a\u3042\u3044\u3046', HTML, 3);
    expect(await readBody(source, 'html', 5)).toBe('a\u3042');
  });
});

describe('decodeBody', () => {
  const sjis = Uint8Array.from([0x83, 0x65, 0x83, 0x58, 0x83, 0x67]); // "\u30c6\u30b9\u30c8" in Shift_JIS

  it('UTF-8 declared by the header, a BOM or a meta tag is read, with or without quotes', () => {
    const utf8 = encoder.encode('<title>\u8a18\u61b6</title>');
    expect(decodeBody(utf8, 'text/html; charset=UTF-8', 'html', false)).toBe('<title>\u8a18\u61b6</title>');
    expect(decodeBody(Uint8Array.from([0xef, 0xbb, 0xbf, ...encoder.encode('a')]), 'text/html', 'html', false)).toBe('a');
    expect(decodeBody(encoder.encode('<meta charset="utf-8"><title>\u8a18</title>'), 'text/html', 'html', false)).toContain('\u8a18');
    expect(decodeBody(encoder.encode('<meta http-equiv="Content-Type" content="text/html; charset=utf-8">\u8a18'), 'text/html', 'html', false)).toContain('\u8a18');
    expect(decodeBody(encoder.encode('<META CHARSET=utf8>\u8a18'), 'text/html', 'html', false)).toContain('\u8a18');
  });

  it('plain UTF-8 with no declaration is read', () => {
    expect(decodeBody(encoder.encode('<title>\u8a18\u61b6</title>'), 'text/html', 'html', false)).toContain('\u8a18\u61b6');
  });

  it('Shift_JIS and EUC-JP are a ContentError, never garbled text (header or meta tag)', () => {
    expect(() => decodeBody(sjis, 'text/html; charset=Shift_JIS', 'html', false)).toThrow(ContentError);
    const meta = Uint8Array.from([...encoder.encode('<meta charset="EUC-JP"><title>'), ...sjis]);
    expect(() => decodeBody(meta, 'text/html', 'html', false)).toThrow('unsupported charset: euc-jp');
    const httpEquiv = encoder.encode('<meta http-equiv="content-type" content="text/html; charset=shift_jis">');
    expect(() => decodeBody(httpEquiv, 'text/html', 'html', false)).toThrow('unsupported charset: shift_jis');
  });

  it('the header wins over the meta tag', () => {
    const body = encoder.encode('<meta charset="shift_jis">\u8a18');
    expect(decodeBody(body, 'text/html; charset=utf-8', 'html', false)).toContain('\u8a18');
  });

  it('bytes that are not UTF-8 with no declaration are a ContentError', () => {
    expect(() => decodeBody(Uint8Array.from([...encoder.encode('<title>'), ...sjis]), 'text/html', 'html', false)).toThrow(
      ContentError,
    );
  });

  it('UTF-16 is a ContentError', () => {
    expect(() => decodeBody(Uint8Array.from([0xff, 0xfe, 0x61, 0x00]), 'text/html', 'html', false)).toThrow(ContentError);
  });
});

describe('decodeUtf8', () => {
  it('agrees with TextDecoder on valid text of every length class, including a long one', () => {
    const text = 'a\u00e9\u3042\ud83d\ude00z'.repeat(3000);
    expect(decodeUtf8(encoder.encode(text))).toBe(text);
    expect(decodeUtf8(new Uint8Array())).toBe('');
  });

  it('turns invalid bytes into U+FFFD and keeps the valid text around them', () => {
    expect(decodeUtf8(Uint8Array.from([0x61, 0x80, 0x62]))).toBe('a\ufffdb');
    expect(decodeUtf8(Uint8Array.from([0xe3, 0x81, 0x61]))).toContain('a');
    for (const bytes of [[0xc0, 0x80], [0xe3, 0x81], [0xed, 0xa0, 0x80], [0xf4, 0x90, 0x80, 0x80], [0xff, 0x41], [0x83, 0x65, 0x83, 0x58]]) {
      expect(decodeUtf8(Uint8Array.from(bytes))).toContain('\ufffd');
    }
  });
});
