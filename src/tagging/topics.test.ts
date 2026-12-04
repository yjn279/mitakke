import { TOPICS } from './topics';

describe('TOPICS', () => {
  it('is the evaluated list: 22 names in this exact order', () => {
    expect(TOPICS.map((t) => t.name)).toEqual([
      '料理・グルメ',
      '音楽',
      'スポーツ',
      '健康・運動',
      'AI・テクノロジー',
      '美術・デザイン',
      '旅行',
      '自然・アウトドア',
      'お金・経済',
      '仕事・キャリア',
      '映画・ドラマ・お笑い',
      '本・読書',
      'アニメ・漫画',
      'ゲーム',
      '日本文化',
      '宇宙・科学',
      '教育・学習',
      'ファッション・美容',
      '暮らし・家族',
      '車・バイク',
      '社会・ニュース',
      '歴史',
    ]);
  });

  it('has no duplicate name, no name inside another, and a hint for each', () => {
    const names = TOPICS.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const a of names) for (const b of names) if (a !== b) expect(b.includes(a)).toBe(false);
    for (const t of TOPICS) expect(t.hint).not.toBe('');
  });
});
