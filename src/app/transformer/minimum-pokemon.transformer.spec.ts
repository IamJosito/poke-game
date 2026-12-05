import { toMinimumPokemon } from './minimum-pokemon.transformer';

describe('toMinimumPokemon', () => {
  it('capitalizes the name and builds the artwork URL from the id', () => {
    const url = 'https://pokeapi.co/api/v2/pokemon/25/';

    const [pokemon] = toMinimumPokemon({
      count: 1,
      next: null,
      previous: null,
      results: [{ name: 'pikachu', url }],
      id: 25,
    });

    expect(pokemon.name).toBe('Pikachu');
    expect(pokemon.url).toBe(url);
    expect(pokemon.officialPokemonArt).toMatch(/official-artwork\/25\.png$/);
  });
});
