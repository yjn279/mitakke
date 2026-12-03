import { File, FileMode } from 'expo-file-system';

import { imageSize } from '../lib/imageSize';
import { clampRatio } from '../lib/masonry';
import { thumbnailUri } from './thumbnails';

/** How much of the start of a file is read to find its size: most files give it in the first part, the rest need more */
const HEADER_BYTES = [16 * 1024, 256 * 1024];

/** How many files are read at once, so that thousands of them do not wait one after another */
const PARALLEL = 16;

/** Width / height of each thumbnail read so far; null when the file is missing or its size cannot be read */
const known = new Map<string, number | null>();

/** The ratio of a saved thumbnail once `loadRatios` has read it; null when it is unknown, missing or unreadable */
export function thumbnailRatio(name: string): number | null {
  return known.get(name) ?? null;
}

async function readRatio(name: string): Promise<number | null> {
  const file = new File(thumbnailUri(name));
  if (!file.exists) return null;
  const handle = file.open(FileMode.ReadOnly);
  try {
    for (const bytes of HEADER_BYTES) {
      handle.offset = 0;
      const size = imageSize(await handle.readBytes(bytes));
      if (size) return clampRatio(size.width, size.height);
    }
    return null;
  } finally {
    handle.close();
  }
}

/** Reads the size of each thumbnail from the start of its file (never decoding the image), once per file. */
export async function loadRatios(names: string[]): Promise<void> {
  const todo = [...new Set(names)].filter((name) => !known.has(name));
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const name = todo[next++];
      known.set(name, await readRatio(name));
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, todo.length) }, worker));
}
