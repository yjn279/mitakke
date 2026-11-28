import { listErrors, replaceErrors, type ErrorState } from './errors';

describe('error messages per source', () => {
  it('replaces only the messages of its own source', () => {
    let state: ErrorState = {};
    state = replaceErrors(state, 'import', ['import broke']);
    state = replaceErrors(state, 'fetch', ['network']);
    state = replaceErrors(state, 'fetch', []);
    expect(listErrors(state).map((e) => e.message)).toEqual(['import broke']);
    state = replaceErrors(state, 'open', ['cannot open']);
    state = replaceErrors(state, 'import', []);
    expect(listErrors(state).map((e) => e.message)).toEqual(['cannot open']);
  });

  it('the same text from two sources is two messages with distinct keys', () => {
    let state: ErrorState = {};
    state = replaceErrors(state, 'save', ['disk error']);
    state = replaceErrors(state, 'load', ['disk error']);
    const list = listErrors(state);
    expect(list).toHaveLength(2);
    expect(new Set(list.map((e) => e.key)).size).toBe(2);
  });

  it('does not change the state it was given', () => {
    const before: ErrorState = { open: ['x'] };
    replaceErrors(before, 'open', []);
    expect(before).toEqual({ open: ['x'] });
  });
});
