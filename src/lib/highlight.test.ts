import { highlightSegments, matchRanges } from './highlight';

describe('matchRanges', () => {
  it('ignores letter case', () => {
    expect(matchRanges('Saturn and SATURN', 'saturn')).toEqual([
      { start: 0, end: 6 },
      { start: 11, end: 17 },
    ]);
  });

  it('finds every term', () => {
    expect(matchRanges('red apple, green pear', 'pear red')).toEqual([
      { start: 0, end: 3 },
      { start: 17, end: 21 },
    ]);
  });

  it('separates terms by a full-width space too', () => {
    expect(matchRanges('abc def', 'abc\u3000def')).toEqual([
      { start: 0, end: 3 },
      { start: 4, end: 7 },
    ]);
  });

  it('finds Japanese', () => {
    expect(matchRanges('\u5bb6\u306e\u671b\u9060\u93e1\u3067\u3001\u571f\u661f\u306e\u74b0', '\u571f\u661f')).toEqual([{ start: 7, end: 9 }]);
  });

  it('treats regular expression characters as plain characters', () => {
    expect(matchRanges('a.b axb (x) a*b', 'a.b')).toEqual([{ start: 0, end: 3 }]);
    expect(matchRanges('f(x) = 1', '(')).toEqual([{ start: 1, end: 2 }]);
    expect(matchRanges('a*b a', 'a*b')).toEqual([{ start: 0, end: 3 }]);
    expect(matchRanges('x[1]\\y', '[1]\\')).toEqual([{ start: 1, end: 5 }]);
  });

  it('merges overlapping and touching matches', () => {
    expect(matchRanges('abcd', 'abc bcd')).toEqual([{ start: 0, end: 4 }]);
    expect(matchRanges('abcd', 'ab cd')).toEqual([{ start: 0, end: 4 }]);
    expect(matchRanges('aaaa', 'aaa')).toEqual([{ start: 0, end: 4 }]);
  });

  it('marks nothing without terms or matches', () => {
    expect(matchRanges('abc', '')).toEqual([]);
    expect(matchRanges('abc', ' \u3000 ')).toEqual([]);
    expect(matchRanges('abc', 'xyz')).toEqual([]);
  });
});

describe('highlightSegments', () => {
  it('cuts the text into plain and matching parts', () => {
    expect(highlightSegments('a Saturn ring', 'saturn')).toEqual([
      { text: 'a ', match: false },
      { text: 'Saturn', match: true },
      { text: ' ring', match: false },
    ]);
  });

  it('returns the whole text as plain when nothing matches', () => {
    expect(highlightSegments('abc', 'x')).toEqual([{ text: 'abc', match: false }]);
    expect(highlightSegments('', 'x')).toEqual([]);
  });

  it('puts the pieces back into the original text', () => {
    const text = 'Saturn (planet) *rings*';
    expect(highlightSegments(text, 'saturn ( *').map((s) => s.text).join('')).toBe(text);
  });
});
