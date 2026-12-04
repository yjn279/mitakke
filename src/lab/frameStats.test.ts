import { summarize } from './frameStats';

describe('summarize', () => {
  it('orders p50 <= p95 <= max whatever the input order', () => {
    const stats = summarize([16, 90, 17, 16.5, 33, 16, 18, 16, 16, 40]);
    expect(stats.p50).toBeLessThanOrEqual(stats.p95);
    expect(stats.p95).toBeLessThanOrEqual(stats.max);
    expect(stats).toEqual({ p50: 17, p95: 90, max: 90, count: 10 });
  });

  it('handles a single interval and does not change its input', () => {
    expect(summarize([16.7])).toEqual({ p50: 16.7, p95: 16.7, max: 16.7, count: 1 });
    const input = [3, 1, 2];
    summarize(input);
    expect(input).toEqual([3, 1, 2]);
  });

  it('fails on an empty input', () => {
    expect(() => summarize([])).toThrow('No frame intervals');
  });
});
