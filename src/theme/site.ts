import type { Item } from '../db';
import { siteKeyOf, siteLabel } from '../lib/site';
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

/**
 * The colour of a site, decided by its name alone: the platform's own colour for the four known ones, otherwise one of
 * the site colours chosen by the name without case and surrounding spaces. Every domain of one site name (`nasa.gov`
 * and `science.nasa.gov` are both Nasa) therefore has one colour.
 * Cards, filter tags and the graph all colour through this.
 */
export function colorOfSite(platform: Platform, name: string): string {
  if (platform !== 'web') return palette.platform[platform];
  return palette.sites[hash(siteKeyOf(name)) % palette.sites.length]!;
}

/** The colour of the site an item belongs to (see `colorOfSite`). */
export function siteColor(item: Pick<Item, 'site' | 'platform' | 'domain'>): string {
  return colorOfSite(item.platform, siteLabel(item));
}
