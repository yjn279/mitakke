import type { Platform } from '../lib/url';
import { palette } from './index';

/** FNV-1a: the same text always gives the same number. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  }
  return (h ^ (h >>> 15)) >>> 0;
}

/** The tag colour of a site: the platform's own colour for the four known ones, otherwise one of the site colours chosen by the domain. */
export function siteColor({ platform, domain }: { platform: Platform; domain: string }): string {
  if (platform !== 'web') return palette.platform[platform];
  const key = domain.trim().toLowerCase().replace(/^www\./, '');
  return palette.sites[hash(key) % palette.sites.length]!;
}
