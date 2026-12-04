/**
 * Deterministic checks on the model's raw answer: what is finally saved as an item's topic and names.
 * Pure functions. The model may only copy names from the page's own text, so every name is checked against it.
 */

/** The page text the model was given. */
export interface TagMaterial {
  title: string;
  description: string;
  firstParagraph: string;
  pageTags: string[];
  hashtags: string[];
}

export interface RawTagging {
  /** The model's broad topic. */
  topic: string;
  names: { name: string; kind: string }[];
}

export interface CheckedTagging {
  /** A name from the fixed list, or null when the model's topic is not on it. */
  topic: string | null;
  /** 0 to MAX_NAMES names, in display order. */
  names: string[];
}

export const MAX_NAMES = 3;
const MAX_NAME_LENGTH = 30;
const MAX_NAME_WORDS = 4;
const TEXT_LIMIT = 300;
const SUPPLIED_LIMIT = 12;
const TITLE_COPY_RATIO = 0.7;

/** Kinds the model reports that are worth keeping; `other` is dropped. */
const DROPPED_KIND = 'other';

const FORMAT_WORDS = new Set([
  'Instagram', 'YouTube', 'TikTok', 'X', 'Twitter', '画像', '動画', 'ビデオ', '投稿', 'ライブ', '記録', 'ニュース', '記事', 'サイト',
  'ページ', 'ブログ', 'ツイート', 'リール', 'チャンネル', '公式', 'オフィシャル',
]);

/** Format words, vague words and embarrassing words, all folded (see `fold`). */
const STOP_WORDS = new Set(
  [
    '初心者', 'コード', '言語', '基本', '方法', 'まとめ', '入門', '解説', '紹介', '画', 'ライト', '質問', '問題', '理由', '対策', '情報', '話題',
    '人', 'もの', 'こと', '家族', '人工物', '宇宙機関', '手順', 'コツ', 'おすすめ', 'ルール', 'レシピ', '作り方', '作品', '人物', '場所', '山',
    '湖', '都市', '一般女性', '流行', '野菜', '英語', 'レストラン', 'ディナー', 'プログラミング言語・ツール', '宇宙科学', '宇宙望遠鏡', '惑星',
    'ランニング', 'マラソン', '投資', 'プログラミング', '筋トレ', 'ヨガ', 'ポーズ', 'ツール', '株', '組織', 'デザイナー', '人類',
    'エンジニア', 'レインボー', 'ファミリーレストラン',
    'followers', 'valley', 'organization', 'dialog', 'laboratory', 'park', 'company', 'course', 'programming', 'language', 'volcano',
    'painting', 'photograph', 'photo', 'travel', 'destination', 'coder', 'tip', 'tips', 'waterfalls', 'science', 'official',
    'wikimedia commons', 'wikipedia', 'spotify', 'apple music', 'big think', 'great work', 'cash', 'egg', 'pale', 'how', 'do',
    'planets', 'universe', 'finance', 'heuristic', 'interaction design', 'service', 'gov', 'national park', 'qiita',
  ].map(fold),
);

/** Words that make a name a page kind rather than a name (Latin ones match whole words only). */
const FORMAT_PARTS = ['tutorial', 'recipe', 'how to', 'language'];

const FORMAT_PART_PATTERN = new RegExp(`(?<![a-z])(${FORMAT_PARTS.join('|')})(?![a-z])`, 'i');
const DATE_PATTERN = /(January|February|March|April|May|June|July|August|September|October|November|December)|^[0-9 ,.:/-]+$/i;
const MIXED_SCRIPT = /[A-Za-z][\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]|[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}][A-Za-z]/u;
const COMMON_LATIN = /^[a-z][a-z '’.-]*$/;
const SYMBOL = /[()（）[\]【】「」『』<>{}]/;
const YEAR = /[0-9]{4}/;
const CJK = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
const PLAIN_LATIN = /^[A-Za-z0-9 '’.-]+$/;

/** The width- and case-insensitive form used to compare names and page text. */
export function fold(text: string): string {
  return text.normalize('NFKC').toLowerCase();
}

/** The name as the model wrote it, trimmed and without leading hash marks. */
export function normalizeName(raw: string): string {
  return raw.trim().replace(/^[#＃\s]+/, '').trim();
}

/** The page's own text, clipped as it was given to the model. */
function textsOf(material: TagMaterial): string[] {
  const supplied = [...material.pageTags, ...material.hashtags].slice(0, SUPPLIED_LIMIT);
  return [material.title, material.description.slice(0, TEXT_LIMIT), material.firstParagraph.slice(0, TEXT_LIMIT), ...supplied];
}

/** The same texts before clipping, in the same order, to see what follows the clip. */
function fullTextsOf(material: TagMaterial): string[] {
  const supplied = [...material.pageTags, ...material.hashtags].slice(0, SUPPLIED_LIMIT);
  return [material.title, material.description, material.firstParagraph, ...supplied];
}

/** A character of Latin script or a digit: what must not touch the edge of a Latin name. */
const WORD_CHAR = /[\p{Script=Latin}\p{N}]/u;

/**
 * Whether the folded name is written in the folded `text`, a clipped copy of `full`. A Latin name matches on word boundaries:
 * the characters right before and after it, in the full text, are not Latin letters or digits. A name cut by the clip is no match.
 */
function occursIn(name: string, text: string, full: string): boolean {
  for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1)) {
    const before = full[at - 1];
    const after = full[at + name.length];
    const cutBefore = WORD_CHAR.test(name[0]) && before !== undefined && WORD_CHAR.test(before);
    const cutAfter = WORD_CHAR.test(name[name.length - 1]) && after !== undefined && WORD_CHAR.test(after);
    if (!cutBefore && !cutAfter) return true;
  }
  return false;
}

/** Why a name is dropped before it is shown, or null to keep it. */
export function dropReason(name: string, kind: string, broadTerms: ReadonlySet<string>): string | null {
  const folded = fold(name);
  if (kind === DROPPED_KIND) return 'kind';
  if (STOP_WORDS.has(folded) || FORMAT_WORDS.has(name) || broadTerms.has(folded)) return 'stop';
  if (name.length < 2 && /[A-Za-z0-9]/.test(name)) return 'stop';
  if (DATE_PATTERN.test(name)) return 'date';
  if (SYMBOL.test(name) || YEAR.test(name)) return 'symbol';
  if (name.split(/\s+/).length > MAX_NAME_WORDS) return 'long';
  if (FORMAT_PART_PATTERN.test(name)) return 'format';
  if (MIXED_SCRIPT.test(name)) return 'mixed';
  if (COMMON_LATIN.test(name) && kind !== 'language_or_tool' && kind !== 'product') return 'latin';
  return null;
}

/** Whether a (multi-word or long) name is just the page title, at least TITLE_COPY_RATIO of it. */
function copiesTitle(name: string, title: string): boolean {
  const n = fold(name);
  const t = fold(title);
  const wordy = name.split(/\s+/).length >= 3 || name.length > 15;
  return wordy && t.includes(n) && n.length >= t.length * TITLE_COPY_RATIO;
}

/** The text with each character folded, remembering where it came from, to find a folded name in the original text. */
function findOriginal(name: string, text: string): { start: number; end: number } | null {
  const target = fold(name);
  let folded = '';
  const starts: number[] = [];
  const ends: number[] = [];
  let at = 0;
  for (const ch of text) {
    const piece = fold(ch);
    for (let i = 0; i < piece.length; i++) {
      starts.push(at);
      ends.push(at + ch.length);
    }
    folded += piece;
    at += ch.length;
  }
  const hit = folded.indexOf(target);
  if (hit < 0 || target.length === 0) return null;
  return { start: starts[hit], end: ends[hit + target.length - 1] };
}

/**
 * The name as the page writes it: the page's own capitalization, and when the page reads "Latin name | 日本語名" the
 * Japanese name next to it.
 */
export function shownName(name: string, texts: string[]): string {
  for (const text of texts) {
    const hit = findOriginal(name, text);
    if (!hit) continue;
    const found = text.slice(hit.start, hit.end);
    if (PLAIN_LATIN.test(found)) {
      const next = /^\s*[|/｜／]\s*([^\s:：|/｜／]+)/.exec(text.slice(hit.end));
      if (next && CJK.test(next[1])) return next[1];
    }
    return found;
  }
  return name;
}

/** Keeps only names that no other kept name contains or is contained by; the longer one stays, in the earlier place. */
function dropOverlaps(names: string[]): string[] {
  return names.filter((name, i) => {
    const f = fold(name);
    return !names.some((other, j) => {
      if (i === j) return false;
      const g = fold(other);
      if (f === g) return j < i;
      return g.includes(f);
    });
  });
}

/** The words of the fixed topics that are never names: each whole topic and each part of one split at "・". */
export function broadTermsOf(topics: readonly string[]): Set<string> {
  return new Set(topics.flatMap((topic) => [topic, ...topic.split('・')]).map(fold));
}

/** The names to save for one item, from the model's raw names and the page text. */
export function checkNames(raw: RawTagging['names'], material: TagMaterial, topics: readonly string[]): string[] {
  const texts = textsOf(material);
  const fulls = fullTextsOf(material).map(fold);
  const haystack = texts.map((text, i) => ({ text: fold(text), full: fulls[i] }));
  const broadTerms = broadTermsOf(topics);
  const kept: string[] = [];
  for (const { name: rawName, kind } of raw) {
    const name = normalizeName(rawName);
    if (name === '' || name.length > MAX_NAME_LENGTH) continue;
    if (!haystack.some(({ text, full }) => occursIn(fold(name), text, full))) continue;
    if (dropReason(name, kind, broadTerms) !== null) continue;
    if (copiesTitle(name, material.title)) continue;
    const shown = shownName(name, texts);
    if (shown.length > MAX_NAME_LENGTH) continue;
    kept.push(shown);
  }
  return dropOverlaps(kept).slice(0, MAX_NAMES);
}

/** The topic to save: the model's topic when it is exactly one of the fixed list, otherwise null. */
export function checkTopic(raw: string, topics: readonly string[]): string | null {
  const topic = raw.trim();
  return topics.includes(topic) ? topic : null;
}

/** The topic and names to save for one item. */
export function checkTagging(raw: RawTagging, material: TagMaterial, topics: readonly string[]): CheckedTagging {
  return { topic: checkTopic(raw.topic, topics), names: checkNames(raw.names, material, topics) };
}
