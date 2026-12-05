import { PokemonDetail } from '../../models/pokemon-detail.model';
import { CaptureContext } from './balls/ball.model';

/** From worst to best, with the largest ring size that earns each one */
export const THROW_QUALITIES = [
  { name: 'normal', bonus: 1, maxRing: 1 },
  { name: 'nice', bonus: 1.2, maxRing: 0.75 },
  { name: 'great', bonus: 1.5, maxRing: 0.52 },
  { name: 'excellent', bonus: 2, maxRing: 0.32 },
] as const;

export type ThrowQuality = (typeof THROW_QUALITIES)[number];

/** Chance with a Poké Ball and a normal throw for the easiest Pokémon */
const EASIEST_CHANCE = 0.45;
const SHAKE_CHECKS = 4;

/** `ring` is the size of the shrinking circle, from 1 (full) to almost 0 */
export function throwQuality(ring: number): ThrowQuality {
  return [...THROW_QUALITIES].reverse().find(({ maxRing }) => ring <= maxRing)!;
}

/**
 * Chance of catching, from 0 to 1. The species sets the chance of a plain throw, and the
 * strength of the ball and the quality of the throw count like that many attempts in one.
 */
export function catchChance(captureRate: number, ballPower: number, throwBonus = 1): number {
  const base = EASIEST_CHANCE * (captureRate / 255) ** 0.75;
  return 1 - (1 - base) ** (ballPower * throwBonus);
}

export type ThrowOutcome = { caught: boolean; shakes: number };

/**
 * Like in the games, the ball has to pass several checks in a row, each one a shake. All
 * of them together succeed with exactly the given chance.
 */
export function rollThrow(chance: number, random: () => number = Math.random): ThrowOutcome {
  const perCheck = chance ** (1 / SHAKE_CHECKS);
  let passed = 0;
  while (passed < SHAKE_CHECKS && (chance >= 1 || random() < perCheck)) {
    passed++;
  }
  return { caught: passed === SHAKE_CHECKS, shakes: Math.min(passed, SHAKE_CHECKS - 1) };
}

/** Chance of running away after breaking free: rare species flee more */
export function fleeChance(captureRate: number): number {
  return 0.08 + 0.17 * (1 - captureRate / 255);
}

/** Seconds the ring takes to close: rare species leave less time */
export function ringSeconds(captureRate: number): number {
  return 1.1 + 1.3 * (captureRate / 255);
}

export type Difficulty = 'easy' | 'medium' | 'hard' | 'extreme';

export function difficulty(chance: number): Difficulty {
  return chance >= 0.4 ? 'easy' : chance >= 0.2 ? 'medium' : chance >= 0.08 ? 'hard' : 'extreme';
}

export function captureContext(
  detail: PokemonDetail,
  capturedIds: ReadonlySet<number>,
  throwNumber: number,
  now: Date,
): CaptureContext {
  return {
    pokemonId: detail.id,
    types: detail.types,
    weightKilograms: detail.weightKilograms,
    baseSpeed: detail.stats.find(({ name }) => name === 'speed')?.value ?? 0,
    baseStatTotal: detail.stats.reduce((total, { value }) => total + value, 0),
    femaleRatio: detail.femaleRatio,
    familyCaught: detail.evolutionStages
      .flat()
      .some((id) => id !== detail.id && capturedIds.has(id)),
    caughtCount: capturedIds.size,
    throwNumber,
    hour: now.getHours(),
  };
}
