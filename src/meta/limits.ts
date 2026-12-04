/** Limits of metadata fetching. Decided only here. */

/** Time until one fetch (all requests and the thumbnail save) is cut off */
export const FETCH_TIMEOUT_MS = 10_000;

/** Number of fetches running at once */
export const MAX_CONCURRENT_FETCHES = 3;

/** Most bytes read from one response body. The rest is not downloaded. */
export const MAX_BODY_BYTES = 2 * 1024 * 1024;

/** Most characters of an HTML page looked at for metadata and tagging material (the metadata is at the top). */
export const MAX_SCAN_CHARS = 200_000;

/** Most `<meta>` tags read from one page. */
export const MAX_META_TAGS = 500;

/** Most items kept in one list of tagging material, and per meta key. */
export const MAX_MATERIAL_ITEMS = 12;
