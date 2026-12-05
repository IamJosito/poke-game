import { PokeGamePreset } from './preset';

describe('PokeGamePreset', () => {
  it('styles the components in use, each with its tokens', () => {
    expect(Object.keys(PokeGamePreset)).toEqual(
      expect.arrayContaining(['primitive', 'semantic', 'components']),
    );
    expect(Object.values(PokeGamePreset.components).every(Boolean)).toBe(true);
    expect(Object.keys(PokeGamePreset.components)).toMatchSnapshot();
  });
});
