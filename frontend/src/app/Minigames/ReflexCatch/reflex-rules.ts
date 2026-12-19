import { Rarity } from '../rarity';

export type ReflexLevel = {
  /** Milliseconds the Pokémon stays in sight each time */
  visibleMs: number;
  /** Width and height of the target, in pixels */
  size: number;
  /** Times it has to be tapped to catch it */
  appearances: number;
  /** Times a decoy shows up, alone or beside the Pokémon */
  decoys: number;
};

/** Rarer Pokémon show up for less time, look smaller and have to be tapped more times */
export const REFLEX_LEVELS: Record<Rarity, ReflexLevel> = {
  common: { visibleMs: 1600, size: 112, appearances: 3, decoys: 1 },
  uncommon: { visibleMs: 1300, size: 96, appearances: 4, decoys: 2 },
  rare: { visibleMs: 1000, size: 80, appearances: 5, decoys: 3 },
  legendary: { visibleMs: 750, size: 64, appearances: 7, decoys: 4 },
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

/** The Pokémon alone, a decoy alone, or both at once */
export type Appearance = 'target' | 'decoy' | 'both';

/**
 * The appearances of a round: one for each tap needed, with the decoys among them. A decoy
 * either joins the Pokémon or comes on its own before it, never first of all, and never after
 * the last tap, so every one of them is seen.
 */
export function reflexPlan(
  appearances: number,
  decoys: number,
  random: () => number = Math.random,
): Appearance[] {
  const together = decoys >= 2 ? 0.55 : 0.35;
  const paired = new Set<number>();
  /** Decoys on their own before each tap */
  const before = Array.from({ length: appearances }, () => 0);
  for (let decoy = 0; decoy < decoys; decoy++) {
    const free = before.map((_, index) => index).filter((index) => index && !paired.has(index));
    if (free.length && random() < together) {
      paired.add(free[Math.floor(random() * free.length)]);
    } else {
      // Before any tap but the first one, which opens the round
      before[1 + Math.floor(random() * (appearances - 1))]++;
    }
  }
  return before.flatMap((alone, index): Appearance[] => [
    ...Array<Appearance>(alone).fill('decoy'),
    paired.has(index) ? 'both' : 'target',
  ]);
}

/** How long a decoy on its own stays, as a share of the time of the Pokémon */
export const DECOY_SHARE = 0.9;

/** How late a decoy can join the Pokémon */
export const DECOY_DELAY_MS = 160;

/** At least this far sideways between the Pokémon and a decoy, so they never overlap */
export const DECOY_GAP = 0.5;

/** A place for a decoy, well away sideways from the Pokémon */
export function decoySpot(target: Spot, random: () => number = Math.random): Spot {
  const x =
    target.x < DECOY_GAP
      ? target.x + DECOY_GAP + random() * (DECOY_GAP - target.x)
      : random() * (target.x - DECOY_GAP);
  return { x, y: random() };
}

export type Grade = 'zap' | 'fast' | 'good';

/** How quick a tap was, from the moment the Pokémon showed up */
export function reactionGrade(milliseconds: number): Grade {
  return milliseconds < 350 ? 'zap' : milliseconds < 550 ? 'fast' : 'good';
}
