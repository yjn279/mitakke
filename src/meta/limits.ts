/** メタデータ取得の上限。ここだけで決める。 */

/** 1件の取得（通信とサムネイルの保存すべて）を打ち切るまでの時間 */
export const FETCH_TIMEOUT_MS = 10_000;

/** 同時に取得する件数 */
export const MAX_CONCURRENT_FETCHES = 3;
