export type PokemonResource = {
  name: string;
  url: string;
};

export type PokemonModel = {
  count: number;
  next: string | null;
  previous: string | null;
  results: PokemonResource[];
  id: number;
};

export type MinimumPokemon = PokemonResource & {
  officialPokemonArt: string;
};
