// Raw shapes returned by https://pokeapi.co/api/v2

export type NamedApiResource = {
  name: string;
  url: string;
};

export type NamedApiResourceList = {
  count: number;
  next: string | null;
  previous: string | null;
  results: NamedApiResource[];
};

export type ApiLanguageEntry = { language: NamedApiResource };

/** Images of one game; which keys exist depends on the game */
export type ApiSpriteSet = {
  front_default?: string | null;
  front_transparent?: string | null;
  front_shiny?: string | null;
  front_shiny_transparent?: string | null;
  front_female?: string | null;
  front_shiny_female?: string | null;
  animated?: ApiSpriteSet;
};

export type ApiPokemon = {
  id: number;
  /** Decimetres */
  height: number;
  /** Hectograms */
  weight: number;
  types: { slot: number; type: NamedApiResource }[];
  abilities: { is_hidden: boolean; ability: NamedApiResource }[];
  stats: { base_stat: number; stat: NamedApiResource }[];
  sprites: ApiSpriteSet & {
    other?: Record<string, ApiSpriteSet>;
    versions?: Record<string, Record<string, ApiSpriteSet>>;
  };
};

export type ApiPokemonSpecies = {
  /** Eighths of females, or -1 without gender */
  gender_rate: number;
  capture_rate: number;
  genera: (ApiLanguageEntry & { genus: string })[];
  /** Oldest games first */
  flavor_text_entries: (ApiLanguageEntry & { flavor_text: string })[];
  evolution_chain: { url: string };
};

export type ApiChainLink = {
  species: NamedApiResource;
  /** The ways it evolves from the one before; none for the first one */
  evolution_details: unknown[];
  evolves_to: ApiChainLink[];
};

export type ApiEvolutionChain = { chain: ApiChainLink };

export type ApiAbility = { name: string; names: (ApiLanguageEntry & { name: string })[] };
