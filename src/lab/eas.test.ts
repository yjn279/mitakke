import eas from '../../eas.json';

describe('eas.json lab profile', () => {
  it('extends production and only sets the lab flag', () => {
    expect(eas.build.lab).toEqual({ extends: 'production', env: { EXPO_PUBLIC_GRAPH_LAB: '1' } });
    expect(eas.build.production).toEqual({ autoIncrement: true });
  });
});
