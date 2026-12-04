import { broadTermsOf, checkNames, checkTagging, checkTopic, dropReason, fold, shownName, type TagMaterial } from './check';

const TOPICS = ['料理・グルメ', 'AI・テクノロジー', 'スポーツ', '宇宙・科学', '自然・アウトドア', '美術・デザイン', '映画・ドラマ・お笑い'];

const material = (m: Partial<TagMaterial>): TagMaterial => ({ title: '', description: '', firstParagraph: '', pageTags: [], hashtags: [], ...m });
const names = (...pairs: [string, string?][]) => pairs.map(([name, kind]) => ({ name, kind: kind ?? 'person' }));

describe('names that stay', () => {
  it('keeps real names written in the page', () => {
    const m = material({ title: '大谷翔平、50本塁打', description: 'ドジャースの大谷翔平が達成。' });
    expect(checkNames(names(['大谷翔平']), m, TOPICS)).toEqual(['大谷翔平']);
  });

  it('keeps Swift and Python, which are lowercase-looking tools only when the kind says so', () => {
    const m = material({ title: 'Swift and Python', description: 'Learn swift and python.' });
    expect(checkNames(names(['Swift', 'language_or_tool'], ['Python', 'language_or_tool']), m, TOPICS)).toEqual(['Swift', 'Python']);
  });

  it('keeps 肉じゃが and 富士山', () => {
    expect(checkNames(names(['肉じゃが', 'dish']), material({ title: '基本の肉じゃが' }), TOPICS)).toEqual(['肉じゃが']);
    expect(checkNames(names(['富士山', 'place']), material({ title: '富士山 - Wikipedia', firstParagraph: '富士山は日本最高峰の山。' }), TOPICS)).toEqual(['富士山']);
  });

  it('writes the name as the page does and merges case-only duplicates', () => {
    const m = material({ title: 'Tour of the Solar System: planets', description: 'the solar system tour' });
    expect(checkNames(names(['the solar system', 'place'], ['The Solar System', 'place']), m, TOPICS)).toEqual(['the Solar System']);
  });

  it('matches across width and case', () => {
    const m = material({ title: 'Swift入門' });
    expect(checkNames(names(['ＳＷＩＦＴ', 'language_or_tool']), m, TOPICS)).toEqual(['Swift']);
  });

  it('uses the Japanese name when the page writes both', () => {
    const m = material({ title: 'Shohei Ohtani | 大谷翔平 | Dodgers' });
    expect(checkNames(names(['Shohei Ohtani']), m, TOPICS)).toEqual(['大谷翔平']);
    expect(shownName('Shohei Ohtani', [m.title])).toBe('大谷翔平');
  });

  it('keeps at most three, in the model order', () => {
    const m = material({ title: 'Alice Bob Carol Dave' });
    const four = names(['Alice'], ['Bob'], ['Carol'], ['Dave']);
    expect(checkNames(four, m, TOPICS)).toEqual(['Alice', 'Bob', 'Carol']);
  });

  it('reads names from the page tags and hashtags', () => {
    const m = material({ title: 'x', pageTags: ['Kenshi Yonezu'], hashtags: ['#米津玄師'] });
    expect(checkNames(names(['米津玄師'], ['Kenshi Yonezu']), m, TOPICS)).toEqual(['米津玄師', 'Kenshi Yonezu']);
  });
});

describe('names that are dropped (embarrassing tags of eval2 round 5)', () => {
  const dropped = (name: string, m: TagMaterial, kind = 'other-kind') => checkNames(names([name, kind]), m, TOPICS);

  it('drops a name that is not in the page text (Kylie Jenner on an egg post)', () => {
    const m = material({ title: 'World Record Egg', description: 'The most liked photo on Instagram.' });
    expect(dropped('Kylie Jenner', m, 'person')).toEqual([]);
  });

  it('drops URL fragments (gov, Service)', () => {
    const m = material({ title: 'Yellowstone', description: 'National Park Service, nps.gov' });
    expect(dropped('gov', m, 'organization')).toEqual([]);
    expect(dropped('Service', m, 'organization')).toEqual([]);
  });

  it('drops a fragment cut out of a longer word', () => {
    expect(dropped('Hawa', material({ title: 'Hawaii Volcanoes' }), 'place')).toEqual([]);
  });

  it('drops a function or name with symbols (confirmationDialog(), Advent Calendar 2023)', () => {
    const m = material({ title: 'SwiftUI confirmationDialog() Nuco Advent Calendar 2023' });
    expect(dropped('confirmationDialog()', m, 'language_or_tool')).toEqual([]);
    expect(dropped('Nuco Advent Calendar 2023', m, 'event')).toEqual([]);
  });

  it('drops generic words (Followers, Planets, エンジニア)', () => {
    const m = material({ title: 'Followers Planets エンジニア' });
    expect(dropped('Followers', m, 'other-kind')).toEqual([]);
    expect(dropped('Planets', m, 'species')).toEqual([]);
    expect(dropped('エンジニア', m, 'person')).toEqual([]);
  });

  it('drops format words, dates, kind other and topic words', () => {
    const m = material({ title: 'Instagram 動画 May 2023 スポーツ' });
    expect(dropped('Instagram', m, 'organization')).toEqual([]);
    expect(dropped('動画', m, 'work')).toEqual([]);
    expect(dropped('May', m, 'event')).toEqual([]);
    expect(dropped('スポーツ', m, 'event')).toEqual([]);
    expect(dropped('動画', m, 'other')).toEqual([]);
  });

  it('drops names of five words or more and names that read as a page kind', () => {
    const m = material({ title: 'Gordon Ramsay recipe and a very long name of a thing', description: 'python tutorial' });
    expect(dropped('a very long name of a thing', m, 'work')).toEqual([]);
    expect(dropped('Gordon Ramsay recipe', m, 'work')).toEqual([]);
    expect(dropped('python tutorial', m, 'language_or_tool')).toEqual([]);
  });

  it('drops a copy of the page title', () => {
    const m = material({ title: 'Yoga For Complete Beginners' });
    expect(dropped('Yoga For Complete Beginners', m, 'work')).toEqual([]);
    expect(checkNames(names(['Midwestern City Lights', 'work']), material({ title: 'Midwestern City Lights' }), TOPICS)).toEqual([]);
  });

  it('drops mixed-script and lowercase common Latin words', () => {
    const m = material({ title: '週night photo hawaii' });
    expect(dropped('週night', m, 'event')).toEqual([]);
    expect(dropped('hawaii', m, 'place')).toEqual([]);
  });

  it('keeps only the longest of overlapping names (CLAUDE / Code)', () => {
    const m = material({ title: 'Claude Code and Claude', description: 'Claude Code' });
    expect(checkNames(names(['Claude', 'product'], ['Claude Code', 'product']), m, TOPICS)).toEqual(['Claude Code']);
  });
});

describe('dropReason', () => {
  const broad = broadTermsOf(TOPICS);
  it('names the rule', () => {
    expect(dropReason('x', 'person', broad)).toBe('stop');
    expect(dropReason('グルメ', 'person', broad)).toBe('stop');
    expect(dropReason('大谷翔平', 'person', broad)).toBeNull();
  });
  it('folds', () => {
    expect(fold('ＡＢＣ')).toBe('abc');
  });
});

describe('topic', () => {
  it('keeps a topic on the fixed list and nothing else', () => {
    expect(checkTopic('料理・グルメ', TOPICS)).toBe('料理・グルメ');
    expect(checkTopic(' スポーツ ', TOPICS)).toBe('スポーツ');
    expect(checkTopic('料理', TOPICS)).toBeNull();
    expect(checkTopic('なし', TOPICS)).toBeNull();
    expect(checkTopic('', TOPICS)).toBeNull();
  });

  it('gives the topic and names together', () => {
    const m = material({ title: '大谷翔平' });
    expect(checkTagging({ topic: 'スポーツ', names: names(['大谷翔平']) }, m, TOPICS)).toEqual({ topic: 'スポーツ', names: ['大谷翔平'] });
    expect(checkTagging({ topic: '野球', names: [] }, m, TOPICS)).toEqual({ topic: null, names: [] });
  });
});

describe('names match the page on word boundaries', () => {
  it('rejects a Latin name cut short of the page word', () => {
    const m = material({ title: 'Portrait of John Charles Duncan' });
    expect(checkNames(names(['John Charles Dunc']), m, TOPICS)).toEqual([]);
    expect(checkNames(names(['John Charles Duncan']), m, TOPICS)).toEqual(['John Charles Duncan']);
  });

  it('rejects a name that ends where the model was given only part of the text', () => {
    const m = material({ title: 'Apollo 17', description: `${'x'.repeat(283)}John Charles Dunc` + 'an was a pilot.' });
    expect(m.description.slice(0, 300)).toMatch(/John Charles Dunc$/);
    expect(checkNames(names(['John Charles Dunc']), m, TOPICS)).toEqual([]);
  });

  it('rejects a Latin name that touches a digit', () => {
    expect(checkNames(names(['Apollo']), material({ title: 'Apollo17 mission' }), TOPICS)).toEqual([]);
  });

  it('accepts a Latin name followed by an apostrophe, a mark or Japanese text', () => {
    expect(checkNames(names(['NASA', 'organization_x']), material({ title: "NASA's new telescope" }), TOPICS)).toEqual(['NASA']);
    expect(checkNames(names(['NASA', 'organization_x']), material({ title: 'NASAが発表' }), TOPICS)).toEqual(['NASA']);
  });

  it('leaves Japanese names alone', () => {
    expect(checkNames(names(['富士山', 'place']), material({ title: '富士山頂からの眺め' }), TOPICS)).toEqual(['富士山']);
  });
});
