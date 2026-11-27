/** 1件のメタデータの取得と状態の決定。通信とサムネイルの保存は引数で受ける（純粋）。 */

import { parseUrl, platformOf } from '../lib/url';
import { parseMeta } from './html';
import {
  authorFromUrl,
  encodeNonAscii,
  instagramAuthor,
  parseTikTokPage,
  parseXOembed,
  parseYouTubeOembed,
  type Found,
} from './sources';

export type FetchedPage = {
  status: number;
  text: string;
  /** リダイレクト後の最終 URL */
  url: string;
};

export type MetaIo = {
  get(url: string): Promise<FetchedPage>;
  /** 画像をダウンロードして保存し、保存名を返す。 */
  saveThumbnail(imageUrl: string): Promise<string>;
};

export type MetaResult = {
  title: string | null;
  author: string | null;
  description: string | null;
  /** 保存したサムネイルのファイル名 */
  thumbnail: string | null;
  status: 'ok' | 'failed';
  /** failed の理由（記録と報告用） */
  error: string | null;
};

async function getOk(io: MetaIo, url: string): Promise<FetchedPage> {
  const page = await io.get(url);
  if (page.status < 200 || page.status >= 300) throw new Error(`HTTP ${page.status}: ${url}`);
  return page;
}

async function lookup(url: string, io: MetaIo): Promise<Found> {
  const host = parseUrl(url)?.host ?? '';
  switch (platformOf(host)) {
    case 'youtube': {
      const page = await getOk(io, `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`);
      return parseYouTubeOembed(JSON.parse(page.text));
    }
    case 'x': {
      const page = await getOk(io, `https://publish.x.com/oembed?url=${encodeURIComponent(url)}`);
      const found = parseXOembed(JSON.parse(page.text));
      // 画像は取れれば使う（D29）。ページ側が取れなくても、主な取得元（oEmbed）が取れていれば失敗にしない。
      try {
        const html = await getOk(io, encodeNonAscii(url));
        return { ...found, imageUrl: parseMeta(html.text, html.url).imageUrl };
      } catch {
        return found;
      }
    }
    case 'tiktok': {
      const page = await getOk(io, encodeNonAscii(url));
      const found = parseTikTokPage(page.text);
      return { ...found, author: authorFromUrl(page.url) ?? found.author };
    }
    case 'instagram': {
      const page = await getOk(io, encodeNonAscii(url));
      const meta = parseMeta(page.text, page.url);
      return { ...meta, author: instagramAuthor(meta.title) };
    }
    case 'web': {
      const page = await getOk(io, encodeNonAscii(url));
      return { ...parseMeta(page.text, page.url), author: null };
    }
  }
}

/** 取得に失敗したときの結果。URL から決まる発信者は残す。 */
export function failedMeta(url: string, error: unknown): MetaResult {
  return {
    title: null,
    author: authorFromUrl(url),
    description: null,
    thumbnail: null,
    status: 'failed',
    error: error instanceof Error ? error.message : String(error),
  };
}

/**
 * 通信の失敗、HTTP エラー、主な取得元にタイトルが無い、サムネイルの保存失敗のどれかで failed
 * （D30）。それまでに取れた値は残す。サムネイルの元の画像が無いだけなら ok。
 */
export async function resolveMeta(url: string, io: MetaIo): Promise<MetaResult> {
  const result: MetaResult = { ...failedMeta(url, ''), status: 'ok', error: null };
  try {
    const found = await lookup(url, io);
    result.title = found.title;
    result.author = found.author ?? result.author;
    result.description = found.description;
    if (!found.title) throw new Error(`no title found: ${url}`);
    if (found.imageUrl) result.thumbnail = await io.saveThumbnail(found.imageUrl);
  } catch (e) {
    result.status = 'failed';
    result.error = e instanceof Error ? e.message : String(e);
  }
  return result;
}
