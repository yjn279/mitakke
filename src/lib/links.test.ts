import { pagesFor } from './links';

describe('pagesFor', () => {
  it('gives the Japanese pages for ja', () => {
    expect(pagesFor('ja')).toEqual({
      privacy: 'https://yjn279.github.io/mitakke/privacy/',
      support: 'https://yjn279.github.io/mitakke/support/',
    });
  });

  it('gives the English pages for en', () => {
    expect(pagesFor('en')).toEqual({
      privacy: 'https://yjn279.github.io/mitakke/en/privacy/',
      support: 'https://yjn279.github.io/mitakke/en/support/',
    });
  });
});
