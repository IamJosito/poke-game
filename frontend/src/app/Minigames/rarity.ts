import { TranslationKey } from '../i18n/translations';
import { Temper, temperOf } from './CircleCatch/temper';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary';

/** The same split of the species as in the capture minigame, where rarer ones are wilder */
const RARITIES: Record<Temper, Rarity> = {
  calm: 'common',
  restless: 'uncommon',
  wild: 'rare',
  legendary: 'legendary',
};

/** How hard the minigames make a species: the rarer, the harder */
export function rarityOf(pokemonId: number, captureRate: number): Rarity {
  return RARITIES[temperOf(pokemonId, captureRate)];
}

/** Grey, green, blue and gold, always shown next to the name of the rarity */
export const RARITY_COLORS: Record<Rarity, string> = {
  common: '#7b8794',
  uncommon: '#27ae60',
  rare: '#2f6fd6',
  legendary: '#d4a017',
};

export function rarityKey(rarity: Rarity): TranslationKey {
  return `rarity.${rarity}`;
}
