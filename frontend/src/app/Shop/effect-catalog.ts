import { BALLS, DEFAULT_BALL } from '../Minigames/CircleCatch/balls/ball-catalog';
import { BallDefinition } from '../Minigames/CircleCatch/balls/ball.model';
import data from './ball-effects.json';

/** Level of an effect: how fancy its flight is, which sets its price and its bonus */
export type EffectLevel = 0 | 1 | 2 | 3;

export type ThrowEffect = {
  id: string;
  /** The ball whose flight, impact and particles it is */
  ball: BallDefinition;
  level: EffectLevel;
  price: number;
  /** Percent of extra pokédollars in each capture thrown with it */
  bonus: number;
};

/** Colour of the label of each level, from the theme's palette */
export const LEVEL_TINTS: Record<EffectLevel, string> = {
  0: 'bg-gray-500',
  1: 'bg-emerald-700',
  2: 'bg-blue-800',
  3: 'bg-purple-700',
};

export const EFFECT_LEVELS: readonly EffectLevel[] = [0, 1, 2, 3];

/** Every effect on sale, in the order of the ball catalog. The server has the same and charges */
export const EFFECTS: readonly ThrowEffect[] = data.effects.map(({ id, ball, level }) => {
  const key = `${level}` as keyof typeof data.prices;
  return {
    id,
    ball: BALLS.find(({ name }) => name === ball)!,
    level: level as EffectLevel,
    price: data.prices[key],
    bonus: data.bonus[key],
  };
});

/** What every ball is thrown with until another effect is chosen: the one of the Poké Ball */
export const DEFAULT_EFFECT_ID = DEFAULT_BALL.name;

export function effectOf(id: string | null | undefined): ThrowEffect | null {
  return EFFECTS.find((effect) => effect.id === id) ?? null;
}

export const DEFAULT_EFFECT: ThrowEffect = effectOf(DEFAULT_EFFECT_ID)!;
