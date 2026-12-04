/** Error messages on the home screen, held per source so that one source never replaces another's (pure). */

export type ErrorSource = 'import' | 'load' | 'fetch' | 'tag' | 'model' | 'save' | 'open';

export type ErrorState = Partial<Record<ErrorSource, string[]>>;

/** Replaces only the messages of `source` (an empty list clears them). */
export function replaceErrors(state: ErrorState, source: ErrorSource, messages: string[]): ErrorState {
  return { ...state, [source]: messages };
}

/** Every message, each tagged with its source for use as a key. */
export function listErrors(state: ErrorState): { key: string; message: string }[] {
  return (Object.entries(state) as [ErrorSource, string[]][]).flatMap(([source, messages]) =>
    messages.map((message, i) => ({ key: `${source}:${i}:${message}`, message })),
  );
}
