import { existsSync } from 'node:fs';
import en from '../../i18n/en.json';
import { PokemonType } from '../../models/pokemon-detail.model';
import { habitatImage, habitatOf } from './habitat';

describe('habitat', () => {
  const types = Object.keys(en.types) as PokemonType[];

  it('gives every type a landscape', () => {
    expect(
      Object.fromEntries(types.map((type) => [type, habitatImage(habitatOf([type]))])),
    ).toMatchSnapshot();
  });

  it('follows the first type, and shows the meadow until the types are known', () => {
    expect(habitatOf(['fire', 'flying'])).toBe('volcano');
    expect(habitatOf(['grass', 'poison'])).toBe('meadow');
    expect(habitatOf([])).toBe('meadow');
  });

  it('has a drawing for every landscape', () => {
    for (const type of types) {
      const path = habitatImage(habitatOf([type])).match(/url\("(.+)"\)/)![1];
      expect(existsSync(`public/${path}`), path).toBe(true);
    }
  });
});
