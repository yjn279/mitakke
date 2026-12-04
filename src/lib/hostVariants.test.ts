import { buildGraph, type GraphItem } from '../graph/build';
import { authorFromUrl } from '../meta/sources';
import { domainOf, normalizeUrl, parseUrl, platformOf } from './url';

const YOUTUBE = ['https://youtu.be/abc123', 'https://www.youtube.com/watch?v=abc123', 'https://m.youtube.com/watch?v=abc123'];
const X = [
  'https://twitter.com/someone/status/42',
  'https://x.com/someone/status/42',
  'https://mobile.twitter.com/someone/status/42',
];

const itemOf = (url: string, id: string): GraphItem => {
  const { host } = parseUrl(url)!;
  const author = authorFromUrl(url) ?? '';
  return { id, platform: platformOf(host), domain: domainOf(host), author, site: '', savedAt: 0 };
};

describe('host variants of one post', () => {
  it.each([YOUTUBE, X])('%j share the normalized URL, platform and author', (...urls) => {
    expect(new Set(urls.map((url) => normalizeUrl(url))).size).toBe(1);
    expect(new Set(urls.map((url) => platformOf(parseUrl(url)!.host))).size).toBe(1);
    expect(new Set(urls.map((url) => authorFromUrl(url))).size).toBe(1);
  });

  it('go into the same hubs of the graph', () => {
    const youtube = buildGraph(YOUTUBE.map((url, i) => itemOf(url.replace('abc123', `v${i}`), `y${i}`)));
    expect(youtube.nodes.filter((n) => n.kind === 'hub').map((n) => n.id)).toEqual(['platform:youtube']);

    const x = buildGraph(X.map((url, i) => itemOf(url.replace('42', `${i}`), `x${i}`)));
    const hubs = x.nodes.filter((n) => n.kind === 'hub');
    expect(hubs.map((n) => n.id)).toEqual(['author:x:@someone', 'platform:x']);
    expect(hubs.every((n) => n.degree === 3)).toBe(true);
  });
});
