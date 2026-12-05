import { Rarity } from '../rarity';

export type MemoryLevel = {
  /** Lights in the pattern */
  length: number;
  /** Milliseconds each light stays on while the pattern is shown */
  litMs: number;
  /** Milliseconds of darkness before each light */
  gapMs: number;
};

/** Rarer Pokémon make longer patterns, and show them faster */
export const MEMORY_LEVELS: Record<Rarity, MemoryLevel> = {
  common: { length: 3, litMs: 600, gapMs: 280 },
  uncommon: { length: 5, litMs: 480, gapMs: 220 },
  rare: { length: 7, litMs: 360, gapMs: 170 },
  legendary: { length: 10, litMs: 260, gapMs: 130 },
};

/** Patterns that can be got wrong before the Pokémon runs away */
export const MEMORY_ATTEMPTS = 3;

export const LIGHT_COUNT = 5;

/** Lights are numbered from 0; the same one can come up twice in a row */
export function randomPattern(length: number, random: () => number = Math.random): number[] {
  return Array.from({ length }, () => Math.floor(random() * LIGHT_COUNT));
}
