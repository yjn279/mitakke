import { formatSavedDate } from './date';

const now = new Date(2026, 10, 28, 12).getTime();

describe('formatSavedDate', () => {
  it('今年は月日だけ', () => {
    const t = new Date(2026, 10, 28, 9).getTime();
    expect(formatSavedDate(t, now, 'ja')).toBe('11月28日');
    expect(formatSavedDate(t, now, 'en')).toBe('Nov 28');
  });

  it('今年以外は年も付く', () => {
    const t = new Date(2025, 10, 28, 9).getTime();
    expect(formatSavedDate(t, now, 'ja')).toBe('2025年11月28日');
    expect(formatSavedDate(t, now, 'en')).toBe('Nov 28, 2025');
  });
});
