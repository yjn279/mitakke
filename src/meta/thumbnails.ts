import { Directory, File, Paths } from 'expo-file-system';

/** サムネイルの置き場（アプリの Documents 内）。DB には保存名だけを持つ。 */
const directory = () => new Directory(Paths.document, 'thumbnails');

export function thumbnailUri(name: string): string {
  return new File(directory(), name).uri;
}

/** 画像をダウンロードして保存し、保存名を返す。 */
export async function downloadThumbnail(
  imageUrl: string,
  name: string,
  signal: AbortSignal,
): Promise<string> {
  directory().create({ idempotent: true, intermediates: true });
  await File.downloadFileAsync(imageUrl, new File(directory(), name), { idempotent: true, signal });
  return name;
}
