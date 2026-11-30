import { cardCaption, cardFetchNote, cardKind, cardTilt } from './card';
import { strings } from '../i18n';

describe('cardTilt', () => {
  it('repeats the pattern in order', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(cardTilt)).toEqual([-1.2, 1.3, -0.9, 0.8, -0.6, -1.2, 1.3]);
  });
});

describe('cardKind', () => {
  it('is a photo with a thumbnail', () => {
    expect(cardKind({ thumbnail: 'a.jpg' })).toBe('photo');
  });

  it('is a memo without one, including while waiting to be fetched', () => {
    expect(cardKind({ thumbnail: '' })).toBe('memo');
  });
});

describe('cardCaption', () => {
  const now = new Date(2026, 10, 29).getTime();
  const savedAt = new Date(2026, 10, 28).getTime();

  it('uses the author when there is one', () => {
    expect(cardCaption({ author: 'Hoshi', domain: 'x.com', savedAt }, now, 'en')).toEqual({
      source: 'Hoshi',
      date: 'Nov 28',
      line: 'Hoshi \u00b7 Nov 28',
    });
  });

  it('falls back to the domain', () => {
    expect(cardCaption({ author: '', domain: 'x.com', savedAt }, now, 'ja')).toEqual({
      source: 'x.com',
      date: '11\u670828\u65e5',
      line: 'x.com \u00b7 11\u670828\u65e5',
    });
  });

  it('joins the source and the date into one line', () => {
    expect(cardCaption({ author: '', domain: 'x.com', savedAt }, now, 'en').line).toBe('x.com \u00b7 Nov 28');
  });

  it('is the date alone when there is no author or domain', () => {
    expect(cardCaption({ author: '', domain: '', savedAt }, now, 'en').line).toBe('Nov 28');
  });
});

describe('cardFetchNote', () => {
  it('speaks only for a failed fetch or one waiting to be retried', () => {
    expect(cardFetchNote({ status: 'failed' })).toBe(strings.fetchFailed);
    expect(cardFetchNote({ status: 'retry' })).toBe(strings.fetchRetry);
    expect(cardFetchNote({ status: 'ok' })).toBe('');
    expect(cardFetchNote({ status: 'pending' })).toBe('');
  });
});
