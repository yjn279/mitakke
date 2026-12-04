// 試験データ（10 / 100 / 1,000 / 10,000 件）の作成。
//
//   node scripts/lab/make-dataset.mjs --fetch   公開 API から実在の URL と題名を一度だけ集め、scripts/lab/raw/ に保存する
//   node scripts/lab/make-dataset.mjs           raw と固定の乱数の種から src/lab/dataset.json を書く
//   node scripts/lab/make-dataset.mjs --check   raw から作り直した結果がコミット済みの dataset.json と一致するときだけ 0 で終わる
//
// dataset.json は 10,000 件の配列で、先頭 10 / 100 / 1,000 件がそれぞれ入れ子の部分集合になる。
// 各件: { url, title, author, platform, domain, site, savedAt (Unix ミリ秒), thumb }。
// thumb はアプリ内で描く 48 枚の画像の番号か null（付けない）。0〜15 は横長、16〜31 は縦長、32〜47 は正方形。

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const RAW_DIR = join(ROOT, 'scripts', 'lab', 'raw');
const OUTPUT = join(ROOT, 'src', 'lab', 'dataset.json');
const { domainOf, normalizeUrl, parseUrl, platformOf } = await import(join(ROOT, 'src', 'lib', 'url.ts'));

const SEED = 20261204;
const TOTAL = 10000;
/** 保存日の範囲: 終わりの日（含まない）から 24 か月さかのぼる */
const END_MS = Date.UTC(2026, 11, 1);
const START_MS = Date.UTC(2024, 11, 1);
const WEEK_MS = 7 * 86400000;

/** 各区分の件数（10,000 件）。YouTube 24%、X 18%、Instagram 8%、TikTok 6%、Web 44% */
const QUOTA = {
  youtube: 2400,
  x: 1800,
  instagram: 800,
  tiktok: 600,
  wikiJa: 800,
  wikiEn: 600,
  news: 1200,
  blog: 1000,
  docs: 800,
};

/** 区分ごとにサムネイルを付ける割合と、選ぶ形（横長 / 縦長 / 正方形）の重み */
const THUMB = {
  youtube: { rate: 0.95, shapes: [0.9, 0, 0.1] },
  x: { rate: 0.4, shapes: [0.5, 0.2, 0.3] },
  instagram: { rate: 0.98, shapes: [0.1, 0.4, 0.5] },
  tiktok: { rate: 0.97, shapes: [0, 1, 0] },
  wikiJa: { rate: 0.5, shapes: [0.3, 0.2, 0.5] },
  wikiEn: { rate: 0.5, shapes: [0.3, 0.2, 0.5] },
  news: { rate: 0.85, shapes: [0.9, 0, 0.1] },
  blog: { rate: 0.45, shapes: [0.7, 0.1, 0.2] },
  docs: { rate: 0.15, shapes: [0.6, 0, 0.4] },
};

/** 1 区分の中で 1 つのドメインが占めてよい最大の割合 */
const DOMAIN_CAP = 0.08;

// ---------------------------------------------------------------- 乱数

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(SEED);
const int = (n) => Math.floor(rng() * n);
const pick = (list) => list[int(list.length)];
const chance = (p) => rng() < p;

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = int(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function weighted(weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  let r = rng() * sum;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/** 標準正規分布（Box-Muller） */
function normal() {
  return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
}

// ---------------------------------------------------------------- 取得（--fetch）

const USER_AGENT = 'test-data-script/1.0 (one-off fetch of public URLs and titles)';
const WAIT_MS = 1100;
const RAW_FILES = { ja: 'wikipedia-ja.json', en: 'wikipedia-en.json', hn: 'hacker-news.json' };
const WIKIPEDIA_REQUESTS = { ja: 6, en: 5 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let requestCount = 0;

async function getJson(url) {
  if (requestCount > 0) await sleep(WAIT_MS);
  requestCount += 1;
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}: ${url}`);
  return response.json();
}

/** 1 行に 1 件ずつ書き、差分を読めるようにする */
function writeRaw(name, key, list) {
  mkdirSync(RAW_DIR, { recursive: true });
  const body = list.map((entry) => `  ${JSON.stringify(entry)}`).join(',\n');
  writeFileSync(join(RAW_DIR, name), `{"${key}": [\n${body}\n]}\n`);
}

async function fetchWikipedia(lang) {
  const titles = new Set();
  for (let i = 0; i < WIKIPEDIA_REQUESTS[lang]; i++) {
    const data = await getJson(
      `https://${lang}.wikipedia.org/w/api.php?action=query&list=random&rnnamespace=0&rnlimit=500&format=json`,
    );
    for (const page of data.query.random) titles.add(page.title);
  }
  writeRaw(RAW_FILES[lang], 'titles', [...titles]);
  console.log(`wikipedia ${lang}: ${titles.size} titles`);
}

async function fetchHackerNews() {
  const base = 'https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=1000&attributesToRetrieve=title,url';
  const urls = [];
  // 24 か月を月ごとに区切り、点数の高い投稿を集める
  for (let m = 0; m < 24; m++) {
    const from = Date.UTC(2024, 11 + m, 1) / 1000;
    const to = Date.UTC(2024, 12 + m, 1) / 1000;
    urls.push(`${base}&numericFilters=${encodeURIComponent(`points>20,created_at_i>=${from},created_at_i<${to}`)}`);
  }
  // 文書・仕様に当たりやすい語
  for (const query of ['documentation', 'docs', 'reference manual', 'specification', 'handbook']) {
    urls.push(`${base}&query=${encodeURIComponent(query)}&numericFilters=${encodeURIComponent('points>10')}`);
  }
  const byUrl = new Map();
  for (const url of urls) {
    const data = await getJson(url);
    for (const hit of data.hits) {
      if (hit.url && hit.title && !byUrl.has(hit.url)) byUrl.set(hit.url, { title: hit.title, url: hit.url });
    }
  }
  writeRaw(RAW_FILES.hn, 'stories', [...byUrl.values()]);
  console.log(`hacker news: ${byUrl.size} stories`);
}

/** 無いファイルだけを集める（ある分は取り直さない） */
async function fetchAll() {
  const missing = (name) => !existsSync(join(RAW_DIR, name));
  if (missing(RAW_FILES.ja)) await fetchWikipedia('ja');
  if (missing(RAW_FILES.en)) await fetchWikipedia('en');
  if (missing(RAW_FILES.hn)) await fetchHackerNews();
  console.log(`${requestCount} requests`);
}

// ---------------------------------------------------------------- raw の読み込み

function readRaw() {
  const missing = Object.values(RAW_FILES).filter((name) => !existsSync(join(RAW_DIR, name)));
  if (missing.length > 0) {
    throw new Error(`raw が無い: ${missing.map((name) => `scripts/lab/raw/${name}`).join(', ')}。--fetch で集めてください。`);
  }
  const read = (name) => JSON.parse(readFileSync(join(RAW_DIR, name), 'utf8'));
  return { ja: read(RAW_FILES.ja).titles, en: read(RAW_FILES.en).titles, hn: read(RAW_FILES.hn).stories };
}

// ---------------------------------------------------------------- Web の項目（実在の URL と題名）

const NEWS_HOSTS = new Set(`nytimes.com bbc.com bbc.co.uk theguardian.com reuters.com bloomberg.com washingtonpost.com wsj.com
cnn.com npr.org apnews.com ft.com economist.com theverge.com arstechnica.com techcrunch.com wired.com theatlantic.com
newyorker.com vice.com nature.com science.org scientificamerican.com technologyreview.com cnbc.com forbes.com
businessinsider.com axios.com politico.com theregister.com engadget.com zdnet.com 404media.co theintercept.com nikkei.com
asahi.com japantimes.co.jp nhk.or.jp aljazeera.com latimes.com usatoday.com independent.co.uk telegraph.co.uk vox.com slate.com
propublica.org cbc.ca abc.net.au spiegel.de lemonde.fr france24.com dw.com cnet.com tomshardware.com phoronix.com
bleepingcomputer.com theconversation.com quantamagazine.org newscientist.com smithsonianmag.com spectrum.ieee.org
hackaday.com lwn.net techradar.com macrumors.com 9to5mac.com gizmodo.com mashable.com thenextweb.com venturebeat.com
semafor.com restofworld.org nbcnews.com cbsnews.com abcnews.go.com foreignpolicy.com timesofindia.indiatimes.com
scmp.com straitstimes.com theage.com.au smh.com.au globalnews.ca thehill.com arstechnica.co.uk`.split(/\s+/));

const DOCS_HOSTS = new Set(`github.com gitlab.com arxiv.org rfc-editor.org datatracker.ietf.org w3.org whatwg.org
developer.mozilla.org docs.rs pkg.go.dev man7.org kernel.org python.org postgresql.org sqlite.org gnu.org llvm.org
docs.python.org nodejs.org rust-lang.org go.dev ruby-lang.org php.net typescriptlang.org react.dev vuejs.org
kubernetes.io docker.com openssl.org ietf.org acm.org ieee.org usenix.org mozilla.org osdev.org`.split(/\s+/));

const SOCIAL_HOSTS = /(^|\.)(youtube\.com|youtu\.be|x\.com|twitter\.com|tiktok\.com|instagram\.com|wikipedia\.org)$/;

function hostMatches(host, set) {
  const parts = host.split('.');
  for (let i = 0; i < parts.length - 1; i++) if (set.has(parts.slice(i).join('.'))) return true;
  return false;
}

/** 実在の URL が属する Web の区分。ニュース → ドキュメント → ブログ（それ以外）の順に決める */
function webKind(host, path) {
  if (hostMatches(host, NEWS_HOSTS)) return 'news';
  if (
    hostMatches(host, DOCS_HOSTS) ||
    /^(docs|developer|developers|learn|manual|reference|api)\./.test(host) ||
    /(readthedocs\.(io|org)|\.docs\.|\.edu$|\.ac\.[a-z]{2}$)/.test(host) ||
    /\/(docs?|documentation|reference|manual|spec|specs|rfc|man)(\/|$)/i.test(path)
  ) {
    return 'docs';
  }
  return 'blog';
}

function wikiItem(lang, title) {
  const host = `${lang}.wikipedia.org`;
  return {
    url: `https://${host}/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
    title: `${title} - Wikipedia`,
  };
}

/** raw から区分ごとの実在の候補を作る。順序は種から決まり、各区分の中で URL（正規化後）は重複しない */
function webPools({ ja, en, hn }) {
  const seen = new Set();
  const take = (item) => {
    let key;
    try {
      key = normalizeUrl(item.url);
    } catch {
      return false;
    }
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  };
  const wiki = (lang, titles) =>
    shuffle([...titles].sort())
      .map((title) => wikiItem(lang, title))
      .filter(take);
  const pools = { wikiJa: wiki('ja', ja), wikiEn: wiki('en', en), news: [], blog: [], docs: [] };
  for (const story of shuffle([...hn].sort((a, b) => (a.url < b.url ? -1 : 1)))) {
    const parsed = parseUrl(story.url);
    if (!parsed || SOCIAL_HOSTS.test(parsed.host) || !take(story)) continue;
    pools[webKind(domainOf(parsed.host), parsed.path)].push(story);
  }
  return pools;
}

/** 指定の数だけ候補から取る。1 つのドメインが多すぎないようにし、足りなければ失敗する */
function takeWeb(kind, pool, quota) {
  const cap = Math.max(1, Math.floor(quota * DOMAIN_CAP));
  const perDomain = new Map();
  const picked = [];
  for (const item of pool) {
    if (picked.length === quota) break;
    const domain = domainOf(parseUrl(item.url).host);
    const count = perDomain.get(domain) ?? 0;
    if (kind !== 'wikiJa' && kind !== 'wikiEn' && count >= cap) continue;
    perDomain.set(domain, count + 1);
    picked.push(item);
  }
  if (picked.length < quota) {
    throw new Error(`${kind} の実在の候補が足りない (${picked.length} / ${quota})。raw を増やしてください。`);
  }
  return picked;
}

// ---------------------------------------------------------------- 発信者

const EN_FIRST = `Alex Emma Liam Olivia Noah Sophia Mason Ava Lucas Mia Ethan Isabella Henry Amelia Jack Chloe Leo Grace Owen Zoe
Daniel Nora Ryan Ella Adam Lily Ben Ruby Sam Hazel Max Ivy Tom Maya Luke Rose Eli Claire Finn Nina`.split(/\s+/);
const EN_LAST = `Smith Johnson Brown Taylor Miller Wilson Moore Clark Lewis Walker Hall Young King Wright Scott Green Baker Adams
Nelson Hill Carter Mitchell Roberts Turner Phillips Campbell Parker Evans Edwards Collins Stewart Morris Rogers Reed Cook
Morgan Bell Murphy Bailey Cooper Ward`.split(/\s+/);
const EN_ADJ = `Daily Quiet Bright Wild Urban Little Golden Silent Rapid Curious Lazy Happy Cosmic Pixel Vintage Modern Hidden
Simple Sunny Cozy Fresh Bold Gentle Lucky Midnight Northern Paper Smart Tiny Warm Wise Nimble Mellow Crisp Brave Clever
Swift Calm Rustic Electric Lunar`.split(/\s+/);
const EN_NOUN = `Notes Lab Studio Journal Kitchen Garden Workshop Review Diary Cast Craft Club Corner Digest Forge Hub Daily Files
Tales Trails Bytes Sketches Almanac Chronicle Outpost Playground Pantry Atlas Radio Report Signal Weekly Works Shorts
Guide Show Room Depot Letters Loop Desk`.split(/\s+/);
const JA_SURNAME = `佐藤 鈴木 高橋 田中 伊藤 渡辺 山本 中村 小林 加藤 吉田 山田 佐々木 山口 松本 井上 木村 林 斎藤 清水 森 池田 橋本
阿部 石川 山崎 前田 藤田 岡田 後藤`.split(/\s+/);
const JA_GIVEN = `健 優 翔 美咲 結衣 大輔 拓也 直樹 愛 真由 蓮 陽菜 悠斗 彩 隼人 菜々 亮 沙織 誠 恵 凛 颯太 莉子 浩二 千尋 裕太 美穂 和也 咲 翼`.split(/\s+/);
const JA_TOPIC = `料理 旅行 筋トレ 猫 ゲーム 経済 歴史 科学 英語 投資 カメラ 音楽 日曜大工 農業 鉄道 登山 読書 犬 釣り 家計 プログラミング
映画 アニメ 宇宙 ランニング 手芸 珈琲 お菓子 車 古道具`.split(/\s+/);
const JA_SUFFIX = ['チャンネル', 'ちゃんねる', '研究所', 'ラボ', 'ニュース', '日記', 'TV', 'の部屋', '通信', 'ノート'];
const HANDLE_WORDS = `yuki haru ren sora mio kaito aoi hina riku saki yuto mei kota nana tsubasa mao sho emi daiki
kana taro rina jun mika ken aya hiro nao rei yuma sakura kazu`.split(/\s+/);
const HANDLE_TOPICS = `cooks travel gram art daily fit cafe photo life notes eats walks reads draws plays gardens studio
journal moments snaps trips bakes runs sings codes makes thrifts`.split(/\s+/);

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** 発信者名の一覧を順位順に作る。全区分を通して重複しない */
function makeAuthorPool(style, size, used) {
  const names = [];
  const make = {
    // YouTube のチャンネル名・X の表示名
    display: () => {
      switch (weighted([4, 3, 2, 3])) {
        case 0:
          return `${pick(EN_FIRST)} ${pick(EN_LAST)}`;
        case 1:
          return `${pick(EN_ADJ)} ${pick(EN_NOUN)}`;
        case 2:
          return `${pick(JA_SURNAME)} ${pick(JA_GIVEN)}`;
        default:
          return `${pick(JA_TOPIC)}${pick(JA_SUFFIX)}`;
      }
    },
    // Instagram・TikTok のアカウント名
    handle: () => {
      const a = chance(0.5) ? `${pick(HANDLE_WORDS)}.${pick(HANDLE_TOPICS)}` : `${pick(HANDLE_WORDS)}_${pick(HANDLE_TOPICS)}`;
      return chance(0.5) ? `${a}${10 + int(990)}` : a;
    },
  }[style];
  let tries = 0;
  while (names.length < size) {
    let name = make();
    if (used.has(name)) {
      if (++tries < 20) continue;
      name = `${name} ${2 + int(98)}`;
      if (used.has(name)) continue;
    }
    tries = 0;
    used.add(name);
    names.push(name);
  }
  return names;
}

/** 順位 r の重みが 1 / r^s の分布（Zipf）から順位を引く関数 */
function zipfSampler(size, s) {
  const cumulative = [];
  let sum = 0;
  for (let r = 1; r <= size; r++) cumulative.push((sum += 1 / Math.pow(r, s)));
  return () => {
    const x = rng() * sum;
    let lo = 0;
    let hi = size - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] > x) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  };
}

/** 区分ごとの発信者の集合。名前の様式・候補数（件数に対する倍率）・Zipf の指数 */
const AUTHOR_SPEC = {
  youtube: { style: 'display', pool: 1.3, s: 1.1 },
  x: { style: 'display', pool: 1.3, s: 1.1 },
  instagram: { style: 'handle', pool: 1.3, s: 1.1 },
  tiktok: { style: 'handle', pool: 1.3, s: 1.1 },
};

// ---------------------------------------------------------------- 題名（SNS の投稿）

const clean = (title) => title.replace(/\s*[(（][^)）]*[)）]\s*$/, '');
const JA_TEMPLATES = [
  (t) => t,
  (t) => `【解説】${t}とは？初心者向けにわかりやすく`,
  (t) => `${t}に行ってきた`,
  (t) => `今日の${t}`,
  (t) => `${t}について思うこと`,
  (t) => `${t}を調べていたらいつの間にか夜になっていた話。気になったので続きもまとめます`,
  (t) => `${t} #おすすめ #保存版`,
  (t) => `【検証】${t}を1週間続けた結果、思っていたのと全然違った`,
  (t) => `${t}、ようやく見られた`,
  (t) => `${t}の魅力を語る`,
];
const EN_TEMPLATES = [
  (t) => t,
  (t) => `${t} explained in 10 minutes`,
  (t) => `Why ${t} matters`,
  (t) => `I tried ${t} for 30 days`,
  (t) => `${t} | Official Trailer`,
  (t) => `Thoughts on ${t}`,
  (t) => `Everything you need to know about ${t}, with notes from the last few months of reading`,
  (t) => `${t} #mustsee #saved`,
  (t) => `Finally got around to ${t}`,
  (t) => `A short story about ${t}`,
];

function socialTitle(topics, japanese) {
  const topic = clean(pick(japanese ? topics.ja : topics.en));
  return pick(japanese ? JA_TEMPLATES : EN_TEMPLATES)(topic);
}

// ---------------------------------------------------------------- 各区分の項目

const ID_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
const randomId = (length) => Array.from({ length }, () => ID_CHARS[int(ID_CHARS.length)]).join('');
const randomDigits = (length) => String(1 + int(9)) + Array.from({ length: length - 1 }, () => int(10)).join('');

function handleOf(author, taken) {
  const base = slug(author) || `user${int(100000)}`;
  let handle = base.slice(0, 15);
  while (taken.has(handle)) handle = `${base.slice(0, 11)}${int(10000)}`;
  taken.add(handle);
  return handle;
}

/** 区分 → 1 件を作る関数（authors は区分ごとの発信者の抽選） */
function socialMakers(topics) {
  const used = new Set();
  const authors = {};
  for (const [kind, spec] of Object.entries(AUTHOR_SPEC)) {
    const size = Math.round(QUOTA[kind] * spec.pool);
    const names = makeAuthorPool(spec.style, size, used);
    const sample = zipfSampler(size, spec.s);
    authors[kind] = () => names[sample()];
  }
  const handles = new Map();
  const takenHandles = new Set();
  const xHandle = (author) => {
    if (!handles.has(author)) handles.set(author, handleOf(author, takenHandles));
    return handles.get(author);
  };
  return {
    youtube: () => {
      const id = randomId(11);
      const r = rng();
      const url =
        r < 0.65
          ? `https://www.youtube.com/watch?v=${id}`
          : r < 0.8
            ? `https://youtu.be/${id}`
            : r < 0.9
              ? `https://www.youtube.com/shorts/${id}`
              : `https://m.youtube.com/watch?v=${id}`;
      return { url, title: socialTitle(topics, chance(0.5)), author: authors.youtube() };
    },
    x: () => {
      const author = authors.x();
      const host = chance(0.85) ? 'x.com' : 'twitter.com';
      return {
        url: `https://${host}/${xHandle(author)}/status/${randomDigits(19)}`,
        title: socialTitle(topics, chance(0.6)),
        author,
      };
    },
    instagram: () => ({
      url: `https://www.instagram.com/${chance(0.75) ? 'p' : 'reel'}/${randomId(11)}/`,
      title: socialTitle(topics, chance(0.6)),
      author: authors.instagram(),
    }),
    tiktok: () => {
      const author = authors.tiktok();
      return {
        url: `https://www.tiktok.com/@${author}/video/${randomDigits(19)}`,
        title: socialTitle(topics, chance(0.5)),
        author,
      };
    },
  };
}

// ---------------------------------------------------------------- 保存日・サムネイル・サイト名

/** 24 か月に、週ごとの山（週の勢いのばらつきと、新しい週ほど多い傾向）を持たせて散らす */
function dateSampler() {
  const weeks = Math.ceil((END_MS - START_MS) / WEEK_MS);
  const weekWeights = Array.from({ length: weeks }, (_, w) => {
    const trend = 0.6 + (0.8 * w) / weeks;
    const burst = chance(0.1) ? 2.5 : 1;
    return trend * burst * Math.exp(0.5 * normal());
  });
  const dayWeights = [1.3, 0.9, 0.9, 0.9, 1, 1.2, 1.5]; // 起点（2024-12-01）は日曜
  const hourWeights = Array.from({ length: 24 }, (_, h) =>
    [0.2, 0.1, 0.05, 0.05, 0.05, 0.1, 0.4, 1.2, 1.5, 0.8, 0.7, 0.9, 1.5, 1.2, 0.8, 0.8, 0.9, 1, 1.2, 1.4, 1.8, 2, 1.6, 0.7][h],
  );
  return () => {
    for (;;) {
      const week = weighted(weekWeights);
      const day = weighted(dayWeights);
      const hour = weighted(hourWeights);
      const ms = START_MS + week * WEEK_MS + day * 86400000 + hour * 3600000 + int(3600000);
      if (ms < END_MS) return ms; // 最後の週が終わりの日を越える分は引き直す
    }
  };
}

function thumbFor(kind) {
  const { rate, shapes } = THUMB[kind];
  if (!chance(rate)) return null;
  return weighted(shapes) * 16 + int(16);
}

const PLATFORM_SITE = { youtube: 'YouTube', x: 'X', tiktok: 'TikTok', instagram: 'Instagram' };
const SECOND_LEVEL = new Set(['co.jp', 'ne.jp', 'or.jp', 'ac.jp', 'co.uk', 'org.uk', 'ac.uk', 'com.au', 'com.br', 'co.in', 'com.cn']);

/** og:site_name が無いときにアプリが使う名前（ドメインの登録名の頭を大文字にする）に合わせる。Wikipedia は固定 */
function siteOf(platform, domain) {
  if (platform !== 'web') return PLATFORM_SITE[platform];
  if (domain.endsWith('wikipedia.org')) return 'Wikipedia';
  const labels = domain.split('.');
  const suffix = labels.length > 2 && SECOND_LEVEL.has(labels.slice(-2).join('.')) ? 2 : 1;
  const registered = labels.length > suffix ? labels[labels.length - suffix - 1] : labels[0];
  const [first, ...rest] = [...registered];
  return [...`${first.toUpperCase()}${rest.join('')}`].slice(0, 24).join('');
}

// ---------------------------------------------------------------- 全体

function build() {
  const raw = readRaw();
  const topics = { ja: raw.ja, en: raw.en };
  const pools = webPools(raw);
  const sampleDate = dateSampler();
  const make = socialMakers(topics);

  const groups = {};
  for (const [kind, quota] of Object.entries(QUOTA)) {
    const base = make[kind] ? Array.from({ length: quota }, make[kind]) : takeWeb(kind, pools[kind], quota);
    groups[kind] = base.map((entry) => {
      const parsed = parseUrl(entry.url);
      if (!parsed) throw new Error(`解釈できない URL: ${entry.url}`);
      const platform = platformOf(parsed.host);
      const domain = domainOf(parsed.host);
      return {
        url: entry.url,
        title: entry.title,
        author: entry.author ?? '',
        platform,
        domain,
        site: siteOf(platform, domain),
        savedAt: sampleDate(),
        thumb: thumbFor(kind),
        order: 0,
      };
    });
  }

  // どの先頭でも区分の割合が全体に近いよう、区分ごとの順位を件数で割った値（にばらつきを加えた値）で並べる
  const items = [];
  for (const group of Object.values(groups)) {
    const shuffled = shuffle(group);
    shuffled.forEach((item, rank) => {
      item.order = (rank + rng()) / shuffled.length;
      items.push(item);
    });
  }
  items.sort((a, b) => a.order - b.order);
  if (items.length !== TOTAL) throw new Error(`件数が ${TOTAL} でない: ${items.length}`);

  const seen = new Set();
  for (const item of items) {
    const key = normalizeUrl(item.url);
    if (seen.has(key)) throw new Error(`URL が重複: ${item.url}`);
    seen.add(key);
  }
  const lines = items.map(({ order, ...item }) => `  ${JSON.stringify(item)}`);
  return `[\n${lines.join(',\n')}\n]\n`;
}

const mode = process.argv[2];
try {
  if (mode === '--fetch') {
    await fetchAll();
  } else if (mode === '--check') {
    const generated = build();
    if (!existsSync(OUTPUT) || readFileSync(OUTPUT, 'utf8') !== generated) {
      throw new Error('src/lab/dataset.json が raw から作り直した結果と一致しない。');
    }
    console.log('dataset.json は raw から再現できる');
  } else if (mode === undefined) {
    mkdirSync(dirname(OUTPUT), { recursive: true });
    writeFileSync(OUTPUT, build());
    console.log(`wrote ${OUTPUT}`);
  } else {
    throw new Error(`知らない引数: ${mode}（--fetch / --check / 引数なし）`);
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
