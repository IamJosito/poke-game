import { effect, Signal, signal, untracked } from '@angular/core';
import { PokemonStat, PokemonType, StatName } from '../models/pokemon-detail.model';
import { StatValues } from '../models/capture.model';
import { ALL_GENERATIONS, isOf } from './generations';
import { SPECIES_COUNT } from './species';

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

/** The types of every species */
export type SpeciesTypes = Record<string, PokemonType[]>;

/** What is the same whatever the species, in both languages, and the types of them all */
export type CommonCatalog = {
  species: SpeciesTypes;
  natures: Record<string, Names & { up: keyof StatValues | null; down: keyof StatValues | null }>;
  abilities: Record<string, Names & { desc: Names; effect: Names }>;
  moves: Record<string, CatalogMove>;
};

/**
 * What only the screens of a species need. `learnsets` holds `[move, level]` pairs of the newest game
 * of each one, `learnable` all it can be taught and `speciesAbilities` the abilities it can have, the
 * hidden one last.
 */
type SpeciesCatalog = {
  /** In the order of `TRAINING_STATS` */
  baseStats: Record<string, number[]>;
  speciesAbilities: Record<string, string[]>;
  learnsets: Record<string, [string, number][]>;
  learnable: Record<string, SpeciesMoves>;
};

/** The common data and those of the species of the generations asked for so far */
export type PokedexCatalog = CommonCatalog & SpeciesCatalog;

/** Keeps what [load] brings for the next times; a failed download is tried again */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let loading: Promise<T> | null = null;
  return () =>
    (loading ??= load().catch((error: unknown) => {
      loading = null;
      throw error;
    }));
}

// The Pokédex of the server comes in parts, which `scripts/pokedex-catalog.mjs` writes, so each
// screen asks only for those it shows. All of them are kept.

/** The types alone, which weigh next to nothing: for the screens that show no more than them */
export const loadSpeciesTypes = once(
  async () => (await import('./species-types.json')).default as unknown as SpeciesTypes,
);

/** For the screens that show Pokémon that already have their moves, their ability and their stats */
export const loadCommonCatalog = once(async (): Promise<CommonCatalog> => {
  const [species, common] = await Promise.all([loadSpeciesTypes(), import('./common.json')]);
  return { species, ...(common.default as unknown as Omit<CommonCatalog, 'species'>) };
});

const generationLoaders = new Map(
  ALL_GENERATIONS.map(({ number }) => [
    number,
    once(
      // One file each, so a new generation needs nothing here
      async () => (await import(`./generations/${number}.json`)).default as SpeciesCatalog,
    ),
  ]),
);

const catalog = signal<PokedexCatalog | null>(null);
const inCatalog = new Set<number>();

/**
 * For the screens that need what [speciesIds] can learn or be: brings their generations. What comes
 * has all those loaded so far, and it is the same object until there is a new one.
 */
export async function loadCatalog(speciesIds: readonly number[]): Promise<PokedexCatalog> {
  const known = speciesIds.filter((id) => id <= SPECIES_COUNT);
  const numbers = ALL_GENERATIONS.filter((generation) =>
    known.some((id) => isOf(generation, id)),
  ).map(({ number }) => number);
  const [common, ...generations] = await Promise.all([
    loadCommonCatalog(),
    ...numbers.map((number) => generationLoaders.get(number)!()),
  ]);
  const before = untracked(catalog);
  let data = before ?? {
    ...common,
    baseStats: {},
    speciesAbilities: {},
    learnsets: {},
    learnable: {},
  };
  for (const [index, own] of generations.entries()) {
    if (!inCatalog.has(numbers[index])) {
      inCatalog.add(numbers[index]);
      data = {
        ...data,
        baseStats: { ...data.baseStats, ...own.baseStats },
        speciesAbilities: { ...data.speciesAbilities, ...own.speciesAbilities },
        learnsets: { ...data.learnsets, ...own.learnsets },
        learnable: { ...data.learnable, ...own.learnable },
      };
    }
  }
  catalog.set(data);
  return data;
}

/** Whether [data] already has what only that species needs */
export function hasSpecies(data: PokedexCatalog, speciesId: number): boolean {
  return speciesId in data.baseStats;
}

/**
 * The catalog, bringing what the species of [speciesIds], which reads signals, need: `null` until the
 * first data arrive and, while those of another generation come, without them (see `hasSpecies`).
 * Must be called from an injection context.
 */
export function catalogOf(speciesIds: () => readonly number[]): Signal<PokedexCatalog | null> {
  effect(() => void loadCatalog(speciesIds()));
  return catalog.asReadonly();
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
