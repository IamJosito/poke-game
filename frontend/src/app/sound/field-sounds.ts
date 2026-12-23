import type { TerrainId, WeatherId } from '../models/battle.model';

/**
 * What is heard while a weather or a terrain lasts: files of every sound pack, like the other
 * effects, `fx/<name>.mp3`. Each one is only downloaded once it is in the battle
 */
export const FIELD_SOUNDS = {
  rain: 'fieldRain',
  heavyRain: 'fieldHeavyRain',
  sun: 'fieldSun',
  extremeSun: 'fieldExtremeSun',
  sandstorm: 'fieldSandstorm',
  snow: 'fieldSnow',
  strongWinds: 'fieldStrongWinds',
  electric: 'fieldElectric',
  grassy: 'fieldGrassy',
  misty: 'fieldMisty',
  psychic: 'fieldPsychic',
} as const satisfies Record<WeatherId | TerrainId, string>;

export type FieldSound = (typeof FIELD_SOUNDS)[keyof typeof FIELD_SOUNDS];

/** The second each of them starts over from, and the one it goes up to */
export const FIELD_LOOP = { from: 0.2, to: 6.2 };

/** A sound of the background that is going on */
export interface FieldLoop {
  /** How loud, from 0 to 1 */
  level(value: number): void;
  stop(): void;
}
