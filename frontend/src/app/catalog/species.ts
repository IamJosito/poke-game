import { count, legendaries } from './species.json';

/** How many species the game has, the first ones of the National Pokédex */
export const SPECIES_COUNT = count;

/** The legendary and mythical ones: only one of each can be caught */
export const LEGENDARIES: readonly number[] = legendaries;
