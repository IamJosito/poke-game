import { InjectionToken } from '@angular/core';
import { TranslationKey } from '../i18n/translations';
import list from './generations.json';
import { SPECIES_COUNT } from './species';

/** A generation: its region and its first and last species in the National Pokédex */
export type Generation = { number: number; region: string; first: number; last: number };

/**
 * Every generation there is, turned on or not. This list is the only place that says which species
 * each one has: the Pokédex and the files of the catalog, which `scripts/pokedex-catalog.mjs` writes,
 * come from it. A new one takes its line there, the name of its region in `regions` and
 * writing the catalog again.
 */
export const ALL_GENERATIONS: readonly Generation[] = list;

/** The generations with all their species in a game with the first [count] ones */
export function generationsUpTo(
  count: number,
  generations: readonly Generation[] = ALL_GENERATIONS,
): Generation[] {
  return generations.filter(({ last }) => last <= count);
}

/** The generations turned on */
export const GENERATIONS = new InjectionToken<readonly Generation[]>('GENERATIONS', {
  providedIn: 'root',
  factory: () => generationsUpTo(SPECIES_COUNT),
});

export function isOf({ first, last }: Generation, speciesId: number): boolean {
  return speciesId >= first && speciesId <= last;
}

/** The name of its region; a test makes sure that every one has it */
export function regionKey({ region }: Generation): TranslationKey {
  return `regions.${region}` as TranslationKey;
}
