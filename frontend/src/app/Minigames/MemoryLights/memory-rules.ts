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

/** How much longer or shorter the darkness before each light is, over and over */
export const GAP_RHYTHM = [1, 1, 2.3, 0.55, 0.55, 1.7, 0.8, 1] as const;

/** One of every three lights stays on for this share of the time */
export const SHORT_LIGHT = 0.7;

export type LightTiming = { gapMs: number; litMs: number };

/** How long the darkness and each light of a pattern last, with pauses and hurries */
export function patternTiming(level: MemoryLevel, length = level.length): LightTiming[] {
  return Array.from({ length }, (_, index) => ({
    gapMs: Math.round(level.gapMs * GAP_RHYTHM[index % GAP_RHYTHM.length]),
    litMs: index % 3 === 2 ? Math.round(level.litMs * SHORT_LIGHT) : level.litMs,
  }));
}

/**
 * The lights that were left when a pattern was got wrong, if it was close: one, or two on a
 * pattern of five or more. Otherwise `null`.
 */
export function nearMiss(length: number, repeated: number): number | null {
  const left = length - repeated;
  return left === 1 || (left === 2 && length >= 5) ? left : null;
}

/** Patterns that can be got wrong before the Pokémon runs away */
export const MEMORY_ATTEMPTS = 3;

export const LIGHT_COUNT = 5;

/** Lights are numbered from 0; the same one can come up twice in a row */
export function randomPattern(length: number, random: () => number = Math.random): number[] {
  return Array.from({ length }, () => Math.floor(random() * LIGHT_COUNT));
}
