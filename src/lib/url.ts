/** URL detection, normalization and platform detection (pure; no React Native / Expo). */

export type Platform = 'youtube' | 'x' | 'tiktok' | 'instagram' | 'web';

export type ParsedUrl = {
  host: string;
  port: string;
  path: string;
  /** The query without `?` (empty if none) */
  query: string;
};

const URL_PATTERN = /^https?:\/\/([^/?#]*)([^?#]*)(?:\?([^#]*))?(?:#.*)?$/i;
const HOST_PATTERN = /^[^\s/?#@:[\]]+$/;

/** Parses only an http / https URL with a host. Nothing is filled in. */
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

/** The trimmed input if it is a URL, otherwise null. */
export function urlFromInput(input: string): string | null {
  // Pasted text often carries zero-width characters at its ends, which `trim` leaves.
  const trimmed = input.replace(/^[\s\u200B-\u200D\u2060\uFEFF]+|[\s\u200B-\u200D\u2060\uFEFF]+$/g, '');
  return parseUrl(trimmed) ? trimmed : null;
}

const withoutWww = (host: string) => host.replace(/^www\./, '');
const isHostOf = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

/** Decides the platform by host name. */
export function platformOf(host: string): Platform {
  const h = withoutWww(host.toLowerCase());
  if (isHostOf(h, 'youtube.com') || h === 'youtu.be') return 'youtube';
  if (isHostOf(h, 'x.com') || isHostOf(h, 'twitter.com')) return 'x';
  if (isHostOf(h, 'tiktok.com')) return 'tiktok';
  if (isHostOf(h, 'instagram.com')) return 'instagram';
  return 'web';
}

/** The domain used for display and search (host without `www.`). */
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

/** The normalized URL used for duplicate detection (never for opening). Throws if unreadable. */
export function normalizeUrl(input: string): string {
  const parsed = parseUrl(input.trim());
  if (!parsed) throw new Error(`Not a readable URL: ${input}`);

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
