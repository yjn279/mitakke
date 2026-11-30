import { holeOf, holesOf } from './spotlight';

describe('holeOf', () => {
  it('grows the rect by the padding on every side', () => {
    expect(holeOf({ x: 100, y: 50, width: 60, height: 40 }, 8, false, 20)).toEqual([92, 42, 76, 56, 20]);
  });

  it('a round hole is rounded by half of its shorter side', () => {
    expect(holeOf({ x: 0, y: 0, width: 44, height: 44 }, 8, true, 20)).toEqual([-8, -8, 60, 60, 30]);
  });
});

describe('holesOf', () => {
  it('keeps two holes in order', () => {
    expect(holesOf([1, 2, 3, 4, 5], [6, 7, 8, 9, 10])).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('collapses a missing second hole to the centre of the first', () => {
    expect(holesOf([10, 20, 40, 60, 5])).toEqual([10, 20, 40, 60, 5, 30, 50, 0, 0, 0]);
  });
});
