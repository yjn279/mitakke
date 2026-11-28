import { Directory, File, Paths } from 'expo-file-system';

import { thumbnailFailure } from './errors';

/** Where thumbnails live (inside the app's Documents). The DB keeps only the saved name. */
const directory = () => new Directory(Paths.document, 'thumbnails');

export function thumbnailUri(name: string): string {
  return new File(directory(), name).uri;
}

/** Downloads and saves the image, and returns the saved name. */
export async function downloadThumbnail(
  imageUrl: string,
  name: string,
  signal: AbortSignal,
): Promise<string> {
  directory().create({ idempotent: true, intermediates: true });
  try {
    await File.downloadFileAsync(imageUrl, new File(directory(), name), { idempotent: true, signal });
  } catch (e) {
    // An aborted or failed download can leave a partial file behind.
    deleteThumbnail(name);
    throw thumbnailFailure(e);
  }
  return name;
}

/** Removes a saved thumbnail. Nothing happens if it does not exist. */
export function deleteThumbnail(name: string): void {
  const file = new File(directory(), name);
  if (file.exists) file.delete();
}
