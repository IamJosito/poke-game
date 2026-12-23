import { PokemonStat, PokemonType, StatName } from '../models/pokemon-detail.model';
import { StatValues } from '../models/capture.model';

type Names = { es: string; en: string };

/** The class of a move: physical, special or status */
export type MoveClass = 'physical' | 'special' | 'status';

/** One move of the Pokédex of the server, with null power or accuracy where it has none */
export type CatalogMove = Names & {
  type: PokemonType;
  cls: MoveClass;
  power: number | null;
  accuracy: number | null;
  pp: number;
  desc: Names;
};

/**
 * The data of the Pokédex of the server in both languages; `scripts/pokedex-catalog.mjs` makes it.
 * `learnsets` holds `[move, level]` pairs and `speciesAbilities` the abilities each species can
 * have, the hidden one last.
 */
export type PokedexCatalog = {
  species: Record<string, PokemonType[]>;
  /** In the order of `TRAINING_STATS` */
  baseStats: Record<string, number[]>;
  natures: Record<string, Names & { up: keyof StatValues | null; down: keyof StatValues | null }>;
  abilities: Record<string, Names & { desc: Names; effect: Names }>;
  moves: Record<string, CatalogMove>;
  speciesAbilities: Record<string, string[]>;
  learnsets: Record<string, [string, number][]>;
};

/** Loaded the first time it is needed, and kept for the next ones */
let catalog: Promise<PokedexCatalog> | null = null;

export function loadCatalog(): Promise<PokedexCatalog> {
  catalog ??= import('./pokedex-catalog.json').then(
    (loaded) => loaded.default as unknown as PokedexCatalog,
  );
  return catalog;
}

/** The moves a species learns by level up to [level], without repeats, in the order it learns them */
export function movesUpTo(
  data: PokedexCatalog,
  speciesId: number,
  level: number,
  keep: readonly string[] = [],
): string[] {
  const ids = new Set(keep);
  for (const [move, from] of data.learnsets[speciesId] ?? []) {
    if (from <= level) {
      ids.add(move);
    }
  }
  return [...ids].filter((id) => id in data.moves);
}

/** Names the stats have in PokeAPI, in the order of `baseStats` */
const STAT_NAMES: readonly StatName[] = [
  'hp',
  'attack',
  'defense',
  'special-attack',
  'special-defense',
  'speed',
];

/** The base stats of a species, as PokeAPI lists them */
export function baseStatsOf(data: PokedexCatalog, speciesId: number): PokemonStat[] {
  return STAT_NAMES.map((name, index) => ({ name, value: data.baseStats[speciesId][index] }));
}
