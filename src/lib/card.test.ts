import { cardCaption, cardFetchNote, cardLook, cardTilt } from './card';
import { strings } from '../i18n';

describe('cardTilt', () => {
  it('repeats the pattern in order', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(cardTilt)).toEqual([-1.2, 1.3, -0.9, 0.8, -0.6, -1.2, 1.3]);
  });
});

describe('cardLook', () => {
  it('is a photo with a thumbnail whose size is known', () => {
    expect(cardLook({ thumbnail: 'a.jpg' }, 1.5)).toEqual({ kind: 'photo', ratio: 1.5 });
  });

  it('is a memo without a thumbnail, including while waiting to be fetched', () => {
    expect(cardLook({ thumbnail: '' }, null)).toEqual({ kind: 'memo' });
  });

  it('is a memo when the photo cannot be read', () => {
    expect(cardLook({ thumbnail: 'a.jpg' }, null)).toEqual({ kind: 'memo' });
  });
});

describe('cardCaption', () => {
  const now = new Date(2026, 10, 29).getTime();
  const savedAt = new Date(2026, 10, 28).getTime();

  it('uses the author when there is one', () => {
    expect(cardCaption({ author: 'Hoshi', domain: 'x.com', savedAt }, now, 'en')).toEqual({
      source: 'Hoshi',
      date: 'Nov 28',
    });
  });

  it('falls back to the domain', () => {
    expect(cardCaption({ author: '', domain: 'x.com', savedAt }, now, 'ja')).toEqual({
      source: 'x.com',
      date: '11\u670828\u65e5',
    });
  });

  it('keeps the whole date however long the source is', () => {
    const source = 'a-very-long-account-name-that-cannot-fit-in-a-narrow-column';
    expect(cardCaption({ author: source, domain: 'x.com', savedAt }, now, 'en')).toEqual({ source, date: 'Nov 28' });
  });

  it('has an empty source when there is no author or domain', () => {
    expect(cardCaption({ author: '', domain: '', savedAt }, now, 'en')).toEqual({ source: '', date: 'Nov 28' });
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
