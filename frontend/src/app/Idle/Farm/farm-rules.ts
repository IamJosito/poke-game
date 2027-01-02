import { Rarity, rarityOf } from '../../Minigames/rarity';
import { captureRateOf } from '../../Minigames/wild-weights';

/** What a tree takes without workers, and the minutes each one saves by rarity. Only to show it */
export const BASE_MINUTES = 45;
export const MINUTES_SAVED: Record<Rarity, number> = {
  common: 2,
  uncommon: 3,
  rare: 5,
  legendary: 8.6,
};

/** The rarity of a species of the Box, which the farm only tells for those working */
export function speciesRarity(pokemonId: number): Rarity {
  return rarityOf(pokemonId, captureRateOf(pokemonId) ?? 255);
}

/** What those minutes are when the trees grow `percent` faster */
export function faster(minutes: number, percent: number): number {
  return roundMinutes((minutes * 100) / (100 + percent));
}

/** At most one decimal, without it for whole numbers */
export function roundMinutes(minutes: number): number {
  return Math.round(minutes * 10) / 10;
}

/** `mm:ss`, with the minutes going over 59 if they have to */
export function countdown(seconds: number): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
}
