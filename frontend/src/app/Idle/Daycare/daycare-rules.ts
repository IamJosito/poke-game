import { BreedingBlock, BreedingData, breedingBlock, speciesBlock } from '../../catalog/breeding';
import { LEGENDARIES } from '../../catalog/species';
import { TranslationKey } from '../../i18n/translations';
import { PokemonCopy } from '../../models/capture.model';

/** Why a Pokémon cannot be left: what it is doing now, or why it does not breed */
export type PairRefusal = 'daycare' | 'farm' | 'team' | 'reserved' | 'legendary' | BreedingBlock;

const busy = (copy: PokemonCopy): PairRefusal | null => {
  if (copy.atDaycare) {
    return 'daycare';
  }
  if (copy.working) {
    return 'farm';
  }
  if (copy.teamSlot !== null) {
    return 'team';
  }
  return copy.reserved ? 'reserved' : null;
};

/** Why that species breeds with nobody, with the legendary ones told apart */
const named = (block: BreedingBlock | null, pokemonId: number): PairRefusal | null =>
  block === 'cannot-breed' && LEGENDARIES.includes(pokemonId) ? 'legendary' : block;

/**
 * Why `copy` cannot be chosen, with `other` already chosen or nobody yet, when only those that never
 * breed or are busy are out. Null when it can.
 */
export function refusalOf(
  data: BreedingData,
  copy: PokemonCopy,
  other: PokemonCopy | null,
): PairRefusal | null {
  const own = speciesBlock(data, copy.pokemonId);
  if (own) {
    return named(own, copy.pokemonId);
  }
  return busy(copy) ?? (other ? breedingBlock(data, other, copy) : null);
}

export const REFUSAL_KEYS: Record<PairRefusal, TranslationKey> = {
  daycare: 'daycare.atDaycare',
  farm: 'daycare.atFarm',
  team: 'daycare.inTeam',
  reserved: 'daycare.reserved',
  legendary: 'daycare.legendary',
  baby: 'daycare.baby',
  'cannot-breed': 'daycare.cannotBreed',
  'two-ditto': 'daycare.twoDitto',
  genderless: 'daycare.genderless',
  'same-gender': 'daycare.sameGender',
  'no-common-group': 'daycare.noCommonGroup',
};
