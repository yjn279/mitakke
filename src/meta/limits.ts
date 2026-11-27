/** Limits of metadata fetching. Decided only here. */

/** Time until one fetch (all requests and the thumbnail save) is cut off */
export const FETCH_TIMEOUT_MS = 10_000;

/** Number of fetches running at once */
export const MAX_CONCURRENT_FETCHES = 3;

/** Most bytes read from one response body. The rest is not downloaded. */
export const MAX_BODY_BYTES = 2 * 1024 * 1024;
