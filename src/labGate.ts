/**
 * The internal (lab) build's code. It is read only when `EXPO_PUBLIC_GRAPH_LAB=1` is set while bundling; otherwise this
 * is `null` and the bundler drops `src/lab/` from the app. The condition must stay written inline like this.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const lab: typeof import('./lab') | null = process.env.EXPO_PUBLIC_GRAPH_LAB === '1' ? require('./lab') : null;
