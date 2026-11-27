/** URL の判定・正規化・プラットフォーム判定（純粋関数。React Native / Expo に依存しない）。 */

export type Platform = 'youtube' | 'x' | 'tiktok' | 'instagram' | 'web';

export type ParsedUrl = {
  host: string;
  port: string;
  path: string;
  /** `?` を除いたクエリ（無ければ空文字） */
  query: string;
};

const URL_PATTERN = /^https?:\/\/([^/?#]*)([^?#]*)(?:\?([^#]*))?(?:#.*)?$/i;
const HOST_PATTERN = /^[^\s/?#@:[\]]+$/;

/** http / https でホストのある URL として読めるときだけ解釈する。何かを補って読むことはしない。 */
export function parseUrl(input: string): ParsedUrl | null {
  if (/\s/.test(input)) return null;
  const match = URL_PATTERN.exec(input);
  if (!match) return null;
  const authority = match[1].slice(match[1].lastIndexOf('@') + 1);
  const portMatch = /:(\d*)$/.exec(authority);
  const host = (portMatch ? authority.slice(0, portMatch.index) : authority).toLowerCase();
  if (!HOST_PATTERN.test(host)) return null;
  return { host, port: portMatch?.[1] ?? '', path: match[2], query: match[3] ?? '' };
}

/** 入力欄の内容が URL ならその文字列（前後の空白を除いたもの）、そうでなければ null。 */
export function urlFromInput(input: string): string | null {
  const trimmed = input.trim();
  return parseUrl(trimmed) ? trimmed : null;
}

const withoutWww = (host: string) => host.replace(/^www\./, '');
const isHostOf = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

/** ホスト名でプラットフォームを決める。 */
export function platformOf(host: string): Platform {
  const h = withoutWww(host.toLowerCase());
  if (isHostOf(h, 'youtube.com') || h === 'youtu.be') return 'youtube';
  if (isHostOf(h, 'x.com') || isHostOf(h, 'twitter.com')) return 'x';
  if (isHostOf(h, 'tiktok.com')) return 'tiktok';
  if (isHostOf(h, 'instagram.com')) return 'instagram';
  return 'web';
}

/** 表示と検索に使うドメイン（`www.` を外したホスト名）。 */
export function domainOf(host: string): string {
  return withoutWww(host.toLowerCase());
}

const TRACKING_PARAMS = new Set(['fbclid', 'gclid', 'igsh', 'igshid']);
const YOUTUBE_NOISE_PARAMS = new Set(['si', 'feature']);

function paramName(param: string): string {
  const eq = param.indexOf('=');
  return (eq < 0 ? param : param.slice(0, eq)).toLowerCase();
}

function youtubeVideoId(host: string, path: string, query: string): string | null {
  const segments = path.split('/').filter(Boolean);
  if (host === 'youtu.be') return segments[0] ?? null;
  if (segments[0] === 'watch') {
    const v = query.split('&').find((p) => paramName(p) === 'v' && p.includes('='));
    return v ? v.slice(v.indexOf('=') + 1) || null : null;
  }
  if ((segments[0] === 'shorts' || segments[0] === 'live') && segments[1]) return segments[1];
  return null;
}

/** 重複の判定に使う正規化 URL（開くための URL には使わない）。URL として読めなければ例外。 */
export function normalizeUrl(input: string): string {
  const parsed = parseUrl(input.trim());
  if (!parsed) throw new Error(`URL として読めません: ${input}`);

  const platform = platformOf(parsed.host);
  let host = withoutWww(parsed.host);
  if (platform !== 'web') host = host.replace(/^(m|mobile)\./, '');
  if (host === 'twitter.com') host = 'x.com';

  if (platform === 'youtube') {
    const id = youtubeVideoId(host, parsed.path, parsed.query);
    if (id) return `https://youtube.com/watch?v=${id}`;
  }

  let params = parsed.query.split('&').filter(Boolean);
  if (platform === 'x' || platform === 'tiktok' || platform === 'instagram') {
    params = [];
  } else {
    params = params.filter((p) => {
      const name = paramName(p);
      return !(
        name.startsWith('utm_') ||
        TRACKING_PARAMS.has(name) ||
        (platform === 'youtube' && YOUTUBE_NOISE_PARAMS.has(name))
      );
    });
    params.sort((a, b) => {
      const [na, nb] = [paramName(a), paramName(b)];
      return na < nb ? -1 : na > nb ? 1 : a < b ? -1 : a > b ? 1 : 0;
    });
  }

  const path = parsed.path === '' ? '/' : parsed.path.length > 1 ? parsed.path.replace(/\/$/, '') : parsed.path;
  const port = parsed.port === '' ? '' : `:${parsed.port}`;
  return `https://${host}${port}${path}${params.length ? `?${params.join('&')}` : ''}`;
}
