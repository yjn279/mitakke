import { normalizeUrl, parseUrl } from './url';
import { SAMPLE_URLS, shouldSeed } from './sample';

describe('shouldSeed', () => {
  it('seeds an empty list on Expo Go, once', () => {
    expect(shouldSeed('storeClient', false, 0)).toBe(true);
    expect(shouldSeed('storeClient', true, 0)).toBe(false);
    expect(shouldSeed('storeClient', false, 1)).toBe(false);
  });

  it('never seeds outside Expo Go', () => {
    for (const env of ['bare', 'standalone', undefined, null, '']) {
      expect(shouldSeed(env, false, 0)).toBe(false);
    }
  });
});

describe('SAMPLE_URLS', () => {
  it('are 12 distinct, readable http(s) URLs', () => {
    expect(SAMPLE_URLS).toHaveLength(12);
    expect(new Set(SAMPLE_URLS.map(normalizeUrl)).size).toBe(12);
    for (const url of SAMPLE_URLS) expect(parseUrl(url)).not.toBeNull();
  });
});
