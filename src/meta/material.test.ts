import { readFileSync } from 'fs';
import { join } from 'path';

import { parseMeta } from './html';
import { firstParagraph, hashtagsIn, pageMaterial, pageTags } from './material';

const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name), 'utf8');

describe('pageMaterial', () => {
  it('takes the first real paragraph and the page tags from a page with material', () => {
    expect(pageMaterial(fixture('article.html'))).toEqual({
      firstParagraph:
        '富士山の吉田ルートは、五合目から山頂まで約6時間かかります。夏の週末は混雑するため、早朝の出発をおすすめします。',
      pageTags: ['富士山', '登山', '装備', '日本百名山', '夏山', 'timelapse'],
    });
  });

  it('stays empty for a page without material (nothing is invented)', () => {
    expect(pageMaterial(fixture('bare.html'))).toEqual({ firstParagraph: '', pageTags: [] });
  });
});

describe('firstParagraph', () => {
  it('is at most 300 characters', () => {
    const long = 'a'.repeat(400);
    expect([...firstParagraph(`<article><p>${long}</p></article>`)]).toHaveLength(300);
  });

  it('needs 50 characters for English and 25 for Japanese', () => {
    expect(firstParagraph(`<p>${'a'.repeat(49)}</p>`)).toBe('');
    expect(firstParagraph(`<p>${'a'.repeat(50)}</p>`)).toBe('a'.repeat(50));
    expect(firstParagraph(`<p>${'あ'.repeat(24)}</p>`)).toBe('');
    expect(firstParagraph(`<p>${'あ'.repeat(25)}</p>`)).toBe('あ'.repeat(25));
  });
});

describe('pageTags', () => {
  it('is at most 12, without duplicates', () => {
    const keywords = Array.from({ length: 20 }, (_, i) => `k${i % 15}`).join(',');
    const tags = pageTags(`<meta name="keywords" content="${keywords}">`);
    expect(tags).toHaveLength(12);
    expect(new Set(tags).size).toBe(12);
  });

  it('reads the tags of a video page', () => {
    expect(pageTags(fixture('youtube-watch.html'))).toEqual(['zoo', 'elephants', 'jawed']);
  });
});

describe('hashtagsIn', () => {
  it('finds hashtags in the texts, full-width marks included, without digits-only tags', () => {
    expect(hashtagsIn('登山 #登山 #Fuji', null, '＃富士山 #2024 #登山 issue #3')).toEqual([
      '#登山',
      '#Fuji',
      '#富士山',
    ]);
  });

  it('is empty without hashtags', () => {
    expect(hashtagsIn('plain', null)).toEqual([]);
  });
});

describe('hostile input stays fast', () => {
  const size = 1_900_000;
  const fast = (run: () => unknown) => {
    const started = Date.now();
    run();
    expect(Date.now() - started).toBeLessThan(500);
  };
  const repeat = (unit: string) => unit.repeat(Math.ceil(size / unit.length));

  it.each([
    ['unclosed <p>', '<p>'],
    ['<p with no end', '<p class="a" '],
    ['unclosed <script>', '<script>'],
    ['unclosed comments', '<!-- '],
    ['unclosed <nav>', '<nav>x'],
    ['unclosed <meta quote', '<meta content="'],
    ['unclosed <title>', '<title>'],
    ['unclosed tags inside a paragraph', '<p>' + '<a '.repeat(1000)],
  ])('%s', (_name, unit) => {
    const html = repeat(unit);
    fast(() => pageMaterial(html));
    fast(() => parseMeta(html, 'https://a.test/'));
  });

  it('thousands of meta tags, same key or distinct', () => {
    const same = repeat('<meta property="article:tag" content="t">');
    fast(() => pageMaterial(same));
    expect(pageMaterial(same).pageTags).toEqual(['t']);
    const distinct = Array.from({ length: 20000 }, (_, i) => `<meta property="article:tag" content="t${i}">`).join('');
    fast(() => pageMaterial(distinct));
    expect(pageMaterial(distinct).pageTags).toHaveLength(12);
  });

  it('still extracts from a normal page after a hostile part', () => {
    const html = `<script>${'<'.repeat(1000)}</script>${fixture('article.html')}`;
    expect(pageMaterial(html).firstParagraph.startsWith('富士山の吉田ルート')).toBe(true);
  });
});
