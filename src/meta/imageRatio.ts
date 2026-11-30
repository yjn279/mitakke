import { File, FileMode } from 'expo-file-system';

import { imageSize } from '../lib/imageSize';
import { clampRatio } from '../lib/masonry';
import { thumbnailUri } from './thumbnails';

/** How much of the start of a file is read to find its size */
const HEADER_BYTES = 256 * 1024;
/** Ratio used for a photo whose size cannot be read */
const UNKNOWN_RATIO = 1;

const known = new Map<string, number>();

/** The ratio of a saved thumbnail, once it has been read by `loadRatios`; the unknown ratio before that */
export function thumbnailRatio(name: string): number {
  return known.get(name) ?? UNKNOWN_RATIO;
}

/** Reads the size of each thumbnail from the start of its file (never the whole image), once per file. */
export async function loadRatios(names: string[]): Promise<void> {
  for (const name of names) {
    if (known.has(name)) continue;
    const file = new File(thumbnailUri(name));
    if (!file.exists) {
      console.warn(`Thumbnail ${name} is missing`);
      known.set(name, UNKNOWN_RATIO);
      continue;
    }
    const handle = file.open(FileMode.ReadOnly);
    try {
      const size = imageSize(await handle.readBytes(HEADER_BYTES));
      if (!size) console.warn(`Could not read the size of thumbnail ${name}`);
      known.set(name, size ? clampRatio(size.width, size.height) : UNKNOWN_RATIO);
    } finally {
      handle.close();
    }
  }
}
