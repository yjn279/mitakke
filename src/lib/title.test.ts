import { displayTitle } from './title';

describe('displayTitle', () => {
  it('prefers the title', () => {
    expect(displayTitle({ title: 'Title', text: 'Shared', domain: 'example.com' })).toBe('Title');
  });

  it('falls back to the shared text', () => {
    expect(displayTitle({ title: '', text: 'Shared', domain: 'example.com' })).toBe('Shared');
  });

  it('falls back to the domain', () => {
    expect(displayTitle({ title: '', text: '', domain: 'example.com' })).toBe('example.com');
  });

  it('treats whitespace-only values as empty', () => {
    expect(displayTitle({ title: ' \n ', text: '  ', domain: 'example.com' })).toBe('example.com');
  });
});
