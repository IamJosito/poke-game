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

/** The ways a species learns a move: by level, by TM, from a tutor or as an egg move */
export const LEARN_METHODS = ['level', 'machine', 'tutor', 'egg'] as const;
export type LearnMethod = (typeof LEARN_METHODS)[number];

/** Each move only in the way that allows it before; those of `level` with the level they ask for */
type SpeciesMoves = { level: Record<string, number> } & Record<
  Exclude<LearnMethod, 'level'>,
  string[]
>;

/**
 * A move that can be chosen for a Pokémon and how its species learns it: `level` is 0 on evolving,
 * and `method` null for one it only has because it already knew it.
 */
export type LearnableMove = { id: string; method: LearnMethod | null; level: number | null };

/**
 * The data of the Pokédex of the server in both languages; `scripts/pokedex-catalog.mjs` makes it.
 * `learnsets` holds `[move, level]` pairs of the newest game of each species, `learnable` all it
 * can be taught and `speciesAbilities` the abilities it can have, the hidden one last.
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
  learnable: Record<string, SpeciesMoves>;
};

/** Loaded the first time it is needed, and kept for the next ones */
let catalog: Promise<PokedexCatalog> | null = null;

export function loadCatalog(): Promise<PokedexCatalog> {
  catalog ??= import('./pokedex-catalog.json').then(
    (loaded) => loaded.default as unknown as PokedexCatalog,
  );
  return catalog;
}

/**
 * The moves a species learns by level up to [level] in its newest game, without repeats, in the
 * order it learns them: those the game gives. What it can be taught is in `learnableMoves`.
 */
export function movesUpTo(data: PokedexCatalog, speciesId: number, level: number): string[] {
  const ids = new Set<string>();
  for (const [move, from] of data.learnsets[speciesId] ?? []) {
    if (from <= level) {
      ids.add(move);
    }
  }
  return [...ids].filter((id) => id in data.moves);
}

/** Every move a species can be taught at [level], and how, plus those of [keep], which it knows */
export function learnableMoves(
  data: PokedexCatalog,
  speciesId: number,
  level: number,
  keep: readonly string[] = [],
): LearnableMove[] {
  const species = data.learnable[speciesId];
  const all = species
    ? LEARN_METHODS.flatMap((method): LearnableMove[] =>
        method === 'level'
          ? Object.entries(species.level).map(([id, from]) => ({ id, method, level: from }))
          : species[method].map((id) => ({ id, method, level: null })),
      )
    : [];
  const ways = new Set(all.map(({ id }) => id));
  return [
    ...all.filter((move) => (move.level ?? 0) <= level || keep.includes(move.id)),
    ...keep.filter((id) => !ways.has(id)).map((id) => ({ id, method: null, level: null })),
  ];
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
