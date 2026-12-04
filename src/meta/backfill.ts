/** The tagging material of an item that was saved before the material was kept: only the page's HTML is fetched again (pure). */

import type { Platform } from '../lib/url';
import { ContentError } from './errors';
import { metaTags } from './html';
import { pageMaterial, type Material } from './material';
import { getOk, type MetaIo } from './resolve';
import { fetchUrl } from './sources';

type Page = Pick<Material, 'firstParagraph' | 'pageTags'>;

/** Only the pages of the web and of YouTube have a first paragraph or tags in their HTML. The other sources gave their text when saved. */
export function hasPageMaterial(platform: Platform): boolean {
  return platform === 'web' || platform === 'youtube';
}

/**
 * Fetches the page HTML once (same request, size and time limits as the first fetch; no thumbnail, no JSON) and takes its material.
 * A page whose content cannot be used gives empty material, so that the item is tagged from what it already has.
 * A network failure (a TransientError) is thrown: the item is tried again at the next launch.
 */
export async function backfillMaterial(url: string, platform: Platform, io: Pick<MetaIo, 'get'>): Promise<Page> {
  try {
    const page = await getOk(io, fetchUrl(url), 'html');
    const material = pageMaterial(page.text, metaTags(page.text));
    // YouTube's watch page gives only the video tags (its paragraphs are the site's own).
    return platform === 'youtube' ? { firstParagraph: '', pageTags: material.pageTags } : material;
  } catch (e) {
    if (e instanceof ContentError) return { firstParagraph: '', pageTags: [] };
    throw e;
  }
}
