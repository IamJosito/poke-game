import { toPokemonList } from './pokemon.transformer';

const toList = (...results: { name: string; url: string }[]) => ({
  count: results.length,
  next: null,
  previous: null,
  results,
});

describe('toPokemonList', () => {
  it('maps the API list to the app model', () => {
    const pokemons = toPokemonList(
      toList(
        { name: 'pikachu', url: 'https://pokeapi.co/api/v2/pokemon/25/' },
        { name: 'mr-mime', url: 'https://pokeapi.co/api/v2/pokemon/122/' },
      ),
    );

    expect(pokemons).toMatchSnapshot();
  });

  it('writes the names that are not just their identifier with a capital letter', () => {
    const named = ['nidoran-f', 'farfetchd', 'ho-oh', 'mime-jr', 'porygon-z', 'deoxys'].map(
      (name, index) => ({ name, url: `https://pokeapi.co/api/v2/pokemon-species/${index + 1}/` }),
    );

    expect(toPokemonList(toList(...named)).map(({ displayName }) => displayName)).toEqual([
      'Nidoran♀',
      'Farfetch’d',
      'Ho-Oh',
      'Mime Jr.',
      'Porygon-Z',
      'Deoxys',
    ]);
  });

  it('fails when a URL has no id', () => {
    expect(() => toPokemonList(toList({ name: 'missingno', url: 'nope' }))).toThrow();
  });
});
