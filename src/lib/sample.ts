/** Sample cards for Expo Go, where the share extension is unavailable (pure; no React Native / Expo). */

/** Public-domain or US-government pages: some with photos, some without, plus one YouTube and one X account. */
export const SAMPLE_URLS = [
  'https://www.youtube.com/@NASA',
  'https://x.com/NASA',
  'https://www.nps.gov/yose/index.htm',
  'https://www.nps.gov/grca/index.htm',
  'https://www.usgs.gov/volcanoes/kilauea',
  'https://en.wikipedia.org/wiki/The_Starry_Night',
  'https://commons.wikimedia.org/wiki/File:NASA-Apollo8-Dec24-Earthrise.jpg',
  'https://www.nasa.gov/image-detail/iss075e0274930/',
  'https://science.nasa.gov/saturn/',
  'https://ja.wikipedia.org/wiki/%E5%AF%8C%E5%A3%AB%E5%B1%B1',
  'https://ja.wikipedia.org/wiki/%E5%9B%BD%E9%9A%9B%E5%AE%87%E5%AE%99%E3%82%B9%E3%83%86%E3%83%BC%E3%82%B7%E3%83%A7%E3%83%B3',
  'https://ja.wikipedia.org/wiki/%E5%AF%8C%E5%B6%BD%E4%B8%89%E5%8D%81%E5%85%AD%E6%99%AF',
] as const;

/** The value of `Constants.executionEnvironment` in Expo Go. Every other build, including releases, differs. */
const EXPO_GO = 'storeClient';

/** Samples go in only on Expo Go, only once, and only into an empty list. */
export function shouldSeed(executionEnvironment: string | null | undefined, alreadySeeded: boolean, count: number): boolean {
  return executionEnvironment === EXPO_GO && !alreadySeeded && count === 0;
}
