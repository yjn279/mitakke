import {
  authorFromUrl,
  encodeNonAscii,
  instagramAuthor,
  parseTikTokPage,
  parseXOembed,
  parseYouTubeOembed,
  thumbnailFileName,
} from './sources';

// Fragments of real responses (checked in 2026-11), reduced to the needed parts.
const youtube = {
  title: 'Me at the zoo',
  author_name: 'jawed',
  type: 'video',
  thumbnail_url: 'https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg',
  html: '<iframe></iframe>',
};
const x = {
  url: 'https://x.com/jack/status/20',
  author_name: 'jack',
  html:
    '<blockquote class="twitter-tweet"><p lang="en" dir="ltr">just setting up my twttr</p>&mdash; jack (@jack) ' +
    '<a href="https://x.com/jack/status/20?ref_src=twsrc%5Etfw">March 21, 2006</a></blockquote>\n' +
    '<script async src="https://platform.x.com/widgets.js" charset="utf-8"></script>\n',
};

describe('parseYouTubeOembed', () => {
  it('reads title, channel name and thumbnail', () => {
    expect(parseYouTubeOembed(youtube)).toEqual({
      title: 'Me at the zoo',
      author: 'jawed',
      description: null,
      imageUrl: 'https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg',
    });
  });
  it('an unexpected shape gives all null', () => {
    for (const bad of [null, 'text', [], 3, {}, { title: 1, author_name: {} }]) {
      expect(parseYouTubeOembed(bad)).toEqual({ title: null, author: null, description: null, imageUrl: null });
    }
  });
});

describe('parseXOembed', () => {
  it('extracts the body', () => {
    expect(parseXOembed(x).title).toBe('just setting up my twttr');
  });
  it('cleans references, line breaks and link tags', () => {
    const json = {
      html: '<blockquote><p lang="ja">Tom &amp; Jerry&#39;s<br>&#x1F600; <a href="https://t.co/x">t.co/x</a></p></blockquote>',
    };
    expect(parseXOembed(json).title).toBe("Tom & Jerry's \u{1F600} t.co/x");
  });
  it('null when the body is missing or malformed', () => {
    expect(parseXOembed({ html: '<blockquote></blockquote>' }).title).toBeNull();
    expect(parseXOembed({ html: '<p></p>' }).title).toBeNull();
    expect(parseXOembed(null).title).toBeNull();
    expect(parseXOembed({ html: 5 }).title).toBeNull();
  });
});

function tiktokPage(data: unknown): string {
  return `<html><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify(data)}</script></html>`;
}

describe('parseTikTokPage', () => {
  it('reads title, author and thumbnail from the page JSON', () => {
    const html = tiktokPage({
      __DEFAULT_SCOPE__: {
        'webapp.video-detail': {
          itemInfo: {
            itemStruct: {
              desc: 'Scramble up ur name & I’ll try to guess it #foryou',
              author: { uniqueId: 'scout2015' },
              video: { cover: 'https://p19.tiktokcdn.com/a.image?x=1' },
            },
          },
        },
      },
    });
    expect(parseTikTokPage(html)).toEqual({
      title: 'Scramble up ur name & I’ll try to guess it #foryou',
      author: '@scout2015',
      description: null,
      imageUrl: 'https://p19.tiktokcdn.com/a.image?x=1',
    });
  });
  it('all null when the JSON is missing, broken or malformed', () => {
    const empty = { title: null, author: null, description: null, imageUrl: null };
    expect(parseTikTokPage('<html></html>')).toEqual(empty);
    expect(
      parseTikTokPage('<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">{oops</script>'),
    ).toEqual(empty);
    expect(parseTikTokPage(tiktokPage({ __DEFAULT_SCOPE__: { 'webapp.video-detail': { statusCode: 10204 } } }))).toEqual(empty);
    expect(parseTikTokPage(tiktokPage([1, 2]))).toEqual(empty);
  });
});

describe('authorFromUrl', () => {
  it('@handle from an X path', () => {
    expect(authorFromUrl('https://x.com/jack/status/20')).toBe('@jack');
    expect(authorFromUrl('https://twitter.com/Jack_1/status/20?s=46')).toBe('@Jack_1');
    expect(authorFromUrl('https://mobile.x.com/jack/status/20')).toBe('@jack');
  });
  it('an X /i/status/ path has no author', () => {
    expect(authorFromUrl('https://x.com/i/status/20')).toBeNull();
    expect(authorFromUrl('https://x.com/jack')).toBeNull();
  });
  it('@handle from a TikTok path; a short URL is null', () => {
    expect(authorFromUrl('https://www.tiktok.com/@scout2015/video/6718335390845095173')).toBe('@scout2015');
    expect(authorFromUrl('https://vm.tiktok.com/ZMabc/')).toBeNull();
  });
  it('other sites are null', () => {
    expect(authorFromUrl('https://www.youtube.com/@jawed')).toBeNull();
    expect(authorFromUrl('https://example.com/@a/status/1')).toBeNull();
    expect(authorFromUrl('not a url')).toBeNull();
  });
});

describe('instagramAuthor', () => {
  it('reads the name from og:title, null otherwise', () => {
    expect(instagramAuthor('Jane Doe on Instagram: "Hello"')).toBe('Jane Doe');
    expect(instagramAuthor('Instagram')).toBeNull();
    expect(instagramAuthor(null)).toBeNull();
  });
});

describe('encodeNonAscii / thumbnailFileName', () => {
  it('encodes only non-ASCII and leaves existing % alone', () => {
    expect(encodeNonAscii('https://ja.wikipedia.org/wiki/\u8a18\u61b6')).toBe(
      'https://ja.wikipedia.org/wiki/%E8%A8%98%E6%86%B6',
    );
    expect(encodeNonAscii('https://example.com/a%20b?q=%E8')).toBe('https://example.com/a%20b?q=%E8');
  });
  it('the thumbnail extension comes from the URL path, else jpg', () => {
    expect(thumbnailFileName('id1', 'https://x.com/a.PNG?x=1')).toBe('id1.png');
    expect(thumbnailFileName('id1', 'https://x.com/a.webp')).toBe('id1.webp');
    expect(thumbnailFileName('id1', 'https://p.tiktokcdn.com/a~tplv.image?dr=1')).toBe('id1.jpg');
  });
});
