import { Rarity } from '../rarity';

export type ReflexLevel = {
  /** Milliseconds the Pokémon stays in sight each time */
  visibleMs: number;
  /** Width and height of the target, in pixels */
  size: number;
  /** Times it has to be tapped to catch it */
  appearances: number;
};

/** Rarer Pokémon show up for less time, look smaller and have to be tapped more times */
export const REFLEX_LEVELS: Record<Rarity, ReflexLevel> = {
  common: { visibleMs: 1600, size: 112, appearances: 3 },
  uncommon: { visibleMs: 1300, size: 96, appearances: 4 },
  rare: { visibleMs: 1000, size: 80, appearances: 5 },
  legendary: { visibleMs: 750, size: 64, appearances: 7 },
};

/** Appearances that can be let go before the Pokémon runs away */
export const REFLEX_ATTEMPTS = 3;

/** Shortest and longest the Pokémon stays hidden, so it cannot be anticipated */
export const WAIT_MS = { min: 500, max: 1400 };

export function waitMs(random: () => number = Math.random): number {
  return Math.round(WAIT_MS.min + random() * (WAIT_MS.max - WAIT_MS.min));
}

/** Place in the scene, from 0 (left or top) to 1 (right or bottom) */
export type Spot = { x: number; y: number };

/** At least this far sideways from the previous place, as a share of the room to move */
export const MIN_JUMP = 0.3;

export function nextSpot(previous: Spot | null, random: () => number = Math.random): Spot {
  // Moving between 0.3 and 0.7 of the width, wrapping around, always lands that far away
  const x = previous ? (previous.x + MIN_JUMP + random() * (1 - 2 * MIN_JUMP)) % 1 : random();
  return { x, y: random() };
}
