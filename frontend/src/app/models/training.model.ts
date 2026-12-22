import { PokemonCopy, StatValues } from './capture.model';
import { Wallet } from './wallet.model';

/** The stats in the order the API lists their points */
export const TRAINING_STATS: readonly (keyof StatValues)[] = [
  'hp',
  'attack',
  'defense',
  'specialAttack',
  'specialDefense',
  'speed',
];

/** The most points one stat takes */
export const STAT_POINTS_MAX = 32;

/** The most points a copy spends in all its stats */
export const TOTAL_POINTS_MAX = 66;

/** The highest level a Pokémon learns moves at */
export const MAX_LEARN_LEVEL = 100;

/** How many moves a copy has */
export const MOVE_SLOTS = 4;

/** What a training sets; the body of `POST /api/captures/copies/:id/training` */
export type TrainingRequest = {
  /** Points of each stat, in the order of [TRAINING_STATS] */
  points: number[];
  /** The four moves, `null` for an empty place; one at least is not */
  moves: (string | null)[];
  nature: string;
  ability: string;
};

/** The copy as it is now and the balance after paying; the answer of that request */
export type TrainingResult = {
  copy: PokemonCopy;
  balance: Wallet;
};

/** Id of what a training charges for, as `GET /api/admin/prices` lists it */
export type TrainingPriceId = 'point' | 'move' | 'nature' | 'ability';

export type TrainingPrices = Record<TrainingPriceId, number>;
