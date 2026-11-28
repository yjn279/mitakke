/** The two kinds of fetch failure (pure). They decide whether an item is retried later. */

/** The content cannot be used (HTTP 4xx, wrong type, unreadable, missing data). Retried only when saved again. */
export class ContentError extends Error {}

/** The fetch did not get a fair answer (network, timeout, HTTP 5xx or 429). Retried at the next launch or return to the foreground. */
export class TransientError extends Error {}

/**
 * Classifies a failed thumbnail download. An HTTP status decides by its code (5xx and 429 retry); a failure to save
 * the file is a content failure; anything else is the connection itself failing, which retries.
 */
export function thumbnailFailure(e: unknown): Error {
  const message = e instanceof Error ? e.message : String(e);
  const status = /\b(?:status|HTTP) (\d{3})\b/.exec(message)?.[1];
  if (status !== undefined) {
    const code = Number(status);
    return code >= 500 || code === 429 ? new TransientError(message) : new ContentError(message);
  }
  if (/Failed to move|without a saved file|no file url/.test(message)) return new ContentError(message);
  return new TransientError(message);
}
