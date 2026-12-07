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

/**
 * Chance with a Poké Ball and a normal throw for the easiest Pokémon. A bit lower than a
 * plain throw used to get, since good throws in a row now add up to half again.
 */
const EASIEST_CHANCE = 0.4;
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

/** Each Nice or better throw in a row adds this much to the bonus of the throw, up to the most */
export const STREAK_STEP = 0.1;
export const MAX_STREAK_BONUS = 0.5;

/**
 * Good throws in a row once the current one has landed: a Nice or better throw adds one, and a
 * normal throw starts again. A miss or a ball that breaks open also ends the streak, which
 * otherwise goes on from one Pokémon to the next.
 */
export function streakAfter(streak: number, quality: ThrowQuality['name']): number {
  return quality === 'normal' ? 0 : streak + 1;
}

/** What a streak multiplies the bonus of the throw by */
export function streakBonus(streak: number): number {
  return 1 + Math.min(streak * STREAK_STEP, MAX_STREAK_BONUS);
}

/** Semitones a good throw sounds higher: by its quality, and one more per earlier good throw */
export function throwPitch(quality: ThrowQuality['name'], streak: number): number {
  const steps = Math.round(MAX_STREAK_BONUS / STREAK_STEP) - 1;
  return THROW_FEEDBACK[quality].semitones + Math.min(Math.max(streak - 1, 0), steps);
}

/** How much a throw that lands shows off: the better it is, the more the scene reacts */
export type ThrowFeedback = {
  /** Pixels the scene shakes from side to side, 0 for none */
  shake: number;
  /** Peak opacity of a white flash over the scene */
  flash: number;
  /** Sparks around the ball */
  particles: number;
  /** Semitones higher its sound plays */
  semitones: number;
  /** Milliseconds of vibration and of pause, one after the other, as `navigator.vibrate` takes them */
  vibration: readonly number[];
};

export const THROW_FEEDBACK: Record<ThrowQuality['name'], ThrowFeedback> = {
  normal: { shake: 0, flash: 0, particles: 0, semitones: 0, vibration: [] },
  nice: { shake: 0, flash: 0.25, particles: 6, semitones: 0, vibration: [15] },
  great: { shake: 3, flash: 0.45, particles: 12, semitones: 2, vibration: [25] },
  excellent: { shake: 6, flash: 0.7, particles: 24, semitones: 3, vibration: [30, 40, 30] },
};

/** A ball that misses the Pokémon */
export const MISS_VIBRATION: readonly number[] = [60];
/** A legendary Pokémon caught: a long rumble that builds up */
export const LEGENDARY_VIBRATION: readonly number[] = [60, 60, 80, 60, 200];

/** Chance of meeting a shiny Pokémon, far more generous than in the games */
export const SHINY_CHANCE = 1 / 100;

/** Whether the next wild Pokémon is shiny. Only for show: it is not saved with the catch */
export function rollShiny(chance = SHINY_CHANCE, random: () => number = Math.random): boolean {
  return random() < chance;
}

/** Chance of running away after breaking free: from 5% for the easiest to 30% for the rarest */
export function fleeChance(captureRate: number): number {
  return 0.05 + 0.25 * (1 - captureRate / 255);
}

/** Seconds the ring takes to close: from 2.4 for the easiest to under 1 for the rarest */
export function ringSeconds(captureRate: number): number {
  return 0.9 + 1.5 * (captureRate / 255);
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
