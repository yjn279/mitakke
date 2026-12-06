import { requireOptionalNativeModule } from 'expo';

import { getModelAvailability, ModelError, queryTagging, topicGuide } from './model';

jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn() }));

const mockRequire = requireOptionalNativeModule as jest.Mock;
const material = { title: '大谷翔平', description: 'd', firstParagraph: 'p', pageTags: ['a'], hashtags: ['b'] };
const topics = [
  { name: 'スポーツ', hint: '野球' },
  { name: '音楽', hint: '曲' },
];

afterEach(() => mockRequire.mockReset());

describe('getModelAvailability', () => {
  it('is unsupported without the native module', async () => {
    mockRequire.mockReturnValue(null);
    expect(await getModelAvailability()).toEqual({ state: 'unsupported', reason: 'native module missing' });
  });

  it.each(['available', 'preparing', 'off', 'unsupported'] as const)('passes through %s', async (state) => {
    mockRequire.mockReturnValue({ availability: async () => ({ state, reason: 'r' }) });
    expect(await getModelAvailability()).toEqual({ state, reason: 'r' });
  });

  it('fails on an unknown state', async () => {
    mockRequire.mockReturnValue({ availability: async () => ({ state: 'weird', reason: '' }) });
    await expect(getModelAvailability()).rejects.toMatchObject({ code: 'failed' });
  });
});

describe('queryTagging', () => {
  it('passes the material, the topic names and the guide, and returns the raw answer', async () => {
    const tag = jest.fn(async () => ({ status: 'ok', topic: 'スポーツ', names: [{ name: '大谷翔平', kind: 'person' }], retried: false }));
    mockRequire.mockReturnValue({ tag });
    expect(await queryTagging(material, topics)).toEqual({ topic: 'スポーツ', names: [{ name: '大谷翔平', kind: 'person' }] });
    expect(tag).toHaveBeenCalledWith('大谷翔平', 'd', 'p', ['a'], ['b'], ['スポーツ', '音楽'], topicGuide(topics));
  });

  it('puts every topic hint into the guide', () => {
    expect(topicGuide(topics)).toBe('大分類の目安（ページが主に何を扱うかで選ぶ）:\nスポーツ=野球\n音楽=曲');
  });

  it('maps a refusal', async () => {
    mockRequire.mockReturnValue({ tag: async () => ({ status: 'refused', reason: 'refusal', retried: true }) });
    await expect(queryTagging(material, topics)).rejects.toMatchObject({ name: 'ModelError', code: 'refused', message: 'refusal' });
  });

  it('maps unavailable', async () => {
    mockRequire.mockReturnValue({ tag: async () => ({ status: 'unavailable', reason: 'iOS < 26', retried: false }) });
    await expect(queryTagging(material, topics)).rejects.toMatchObject({ code: 'unavailable', message: 'iOS < 26' });
  });

  it('maps other native errors to failed', async () => {
    mockRequire.mockReturnValue({ tag: jest.fn().mockRejectedValue(new Error('boom')) });
    const e = await queryTagging(material, topics).catch((x) => x);
    expect(e).toBeInstanceOf(ModelError);
    expect(e).toMatchObject({ code: 'failed', message: 'boom' });
  });

  it('maps the native timeout (no answer within 60 s) to timeout', async () => {
    mockRequire.mockReturnValue({ tag: async () => ({ status: 'timeout', reason: 'the model did not answer within 60 s', retried: false }) });
    await expect(queryTagging(material, topics)).rejects.toMatchObject({ name: 'ModelError', code: 'timeout', message: 'the model did not answer within 60 s' });
  });

  it('is unavailable without the native module', async () => {
    mockRequire.mockReturnValue(null);
    await expect(queryTagging(material, topics)).rejects.toMatchObject({ code: 'unavailable' });
  });
});
