import { NamedApiResourceList } from '../models/pokeapi.model';

/** Response of the PokeAPI list with the given names, numbered from 1 */
export function pokemonListResponse(...names: string[]): NamedApiResourceList {
  return {
    count: names.length,
    next: null,
    previous: null,
    results: names.map((name, index) => ({
      name,
      url: `https://pokeapi.co/api/v2/pokemon/${index + 1}/`,
    })),
  };
}
