import { formatSavedDate } from './date';

const now = new Date(2026, 10, 28, 12).getTime();

// Japanese expectations are written as escapes: 11/28 is "11<month>28<day>".
const JA_MONTH = '\u6708';
const JA_DAY = '\u65e5';
const JA_YEAR = '\u5e74';

describe('formatSavedDate', () => {
  it('shows only month and day for this year', () => {
    const t = new Date(2026, 10, 28, 9).getTime();
    expect(formatSavedDate(t, now, 'ja')).toBe(`11${JA_MONTH}28${JA_DAY}`);
    expect(formatSavedDate(t, now, 'en')).toBe('Nov 28');
  });

  it('adds the year for other years', () => {
    const t = new Date(2025, 10, 28, 9).getTime();
    expect(formatSavedDate(t, now, 'ja')).toBe(`2025${JA_YEAR}11${JA_MONTH}28${JA_DAY}`);
    expect(formatSavedDate(t, now, 'en')).toBe('Nov 28, 2025');
  });

  it('uses the year of now, so January sees last December with a year', () => {
    const january = new Date(2027, 0, 2, 12).getTime();
    const t = new Date(2026, 11, 31, 9).getTime();
    expect(formatSavedDate(t, january, 'en')).toBe('Dec 31, 2026');
  });
});
