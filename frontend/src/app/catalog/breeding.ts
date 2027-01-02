import type { PokemonCopy } from '../models/capture.model';

// Who breeds with whom at the daycare and what hatches. The server has the same rule in
// `daycare/Breeding.kt`, and both are checked against `breeding-cases.json`.

const DITTO = 132;
const PHIONE = 489;
const MANAPHY = 490;
const NO_EGGS = 'no-eggs';

/** The species that share an egg: from either of them, any of the two may hatch */
const SHARED_EGGS: readonly (readonly number[])[] = [
  // Nidoran♀ and Nidoran♂
  [29, 32],
  // Volbeat and Illumise
  [313, 314],
];

/** Cycles of the official games that are one battle of the egg */
const CYCLES_PER_BATTLE = 5;

/** What the daycare needs of a species; `first` is the first stage of its line, if it is another */
export type BreedingSpecies = {
  groups: readonly string[];
  cycles: number;
  baby?: boolean;
  first?: number;
};

export type BreedingData = Readonly<Record<string, BreedingSpecies>>;

/** One of the couple, as far as breeding goes; `gender` is null when its species has none */
export type Parent = Pick<PokemonCopy, 'pokemonId' | 'gender'>;

/** Why two Pokémon cannot breed */
export type BreedingBlock =
  'baby' | 'cannot-breed' | 'two-ditto' | 'genderless' | 'same-gender' | 'no-common-group';

let loading: Promise<BreedingData> | null = null;

/** The data of every species, which only the daycare downloads; a failed download is tried again */
export function loadBreeding(): Promise<BreedingData> {
  return (loading ??= import('./breeding.json').then(
    (file) => file.default as unknown as BreedingData,
    (error: unknown) => {
      loading = null;
      throw error;
    },
  ));
}

/** Why that species breeds with nobody, or null when there is someone it can breed with */
export function speciesBlock(data: BreedingData, pokemonId: number): BreedingBlock | null {
  const species = data[pokemonId];
  if (species.baby) {
    return 'baby';
  }
  return species.groups.includes(NO_EGGS) ? 'cannot-breed' : null;
}

/**
 * Why the two cannot breed, or null when they can: those of a common egg group that are male and
 * female, or any that breeds with a Ditto. One without gender only breeds with Ditto.
 */
export function breedingBlock(
  data: BreedingData,
  first: Parent,
  second: Parent,
): BreedingBlock | null {
  const alone = [speciesBlock(data, first.pokemonId), speciesBlock(data, second.pokemonId)];
  if (alone.includes('baby')) {
    return 'baby';
  }
  if (alone.includes('cannot-breed')) {
    return 'cannot-breed';
  }
  const dittos = [first, second].filter((parent) => parent.pokemonId === DITTO).length;
  if (dittos > 0) {
    return dittos === 2 ? 'two-ditto' : null;
  }
  if (!first.gender || !second.gender) {
    return 'genderless';
  }
  if (first.gender === second.gender) {
    return 'same-gender';
  }
  const { groups } = data[first.pokemonId];
  return data[second.pokemonId].groups.some((group) => groups.includes(group))
    ? null
    : 'no-common-group';
}

/**
 * The species that may hatch from the egg of the two, none when they cannot breed: the first stage of
 * the mother, or of the one that is not Ditto.
 */
export function offspringSpecies(data: BreedingData, first: Parent, second: Parent): number[] {
  if (breedingBlock(data, first, second)) {
    return [];
  }
  const firstIsSource =
    second.pokemonId === DITTO || (first.pokemonId !== DITTO && first.gender === 'female');
  const { pokemonId } = firstIsSource ? first : second;
  const stage = data[pokemonId].first ?? pokemonId;
  // Manaphy lays Phione, which does not evolve into it
  if (stage === MANAPHY) {
    return [PHIONE];
  }
  return [...(SHARED_EGGS.find((eggs) => eggs.includes(stage)) ?? [stage])];
}

/** The battles to win for the egg of that species to be ready to open */
export function hatchBattles(data: BreedingData, pokemonId: number): number {
  return Math.max(1, Math.floor(data[pokemonId].cycles / CYCLES_PER_BATTLE));
}
