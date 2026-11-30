import { File, FileMode } from 'expo-file-system';

import { imageSize } from '../lib/imageSize';
import { clampRatio } from '../lib/masonry';
import { thumbnailUri } from './thumbnails';

/** How much of the start of a file is read to find its size */
const HEADER_BYTES = 256 * 1024;

/** Width / height of each thumbnail read so far; null when the file is missing or its size cannot be read */
const known = new Map<string, number | null>();

/** The ratio of a saved thumbnail once `loadRatios` has read it; null when it is unknown, missing or unreadable */
export function thumbnailRatio(name: string): number | null {
  return known.get(name) ?? null;
}

/** Reads the size of each thumbnail from the start of its file (never the whole image), once per file. */
export async function loadRatios(names: string[]): Promise<void> {
  for (const name of names) {
    if (known.has(name)) continue;
    const file = new File(thumbnailUri(name));
    if (!file.exists) {
      known.set(name, null);
      continue;
    }
    const handle = file.open(FileMode.ReadOnly);
    try {
      const size = imageSize(await handle.readBytes(HEADER_BYTES));
      known.set(name, size ? clampRatio(size.width, size.height) : null);
    } finally {
      handle.close();
    }
  }
}
