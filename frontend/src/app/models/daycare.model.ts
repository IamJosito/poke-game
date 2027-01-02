import { PokemonCopy } from './capture.model';

/** One of a couple left at the daycare */
export type DaycareParent = {
  copyId: number;
  pokemonId: number;
  shiny: boolean;
  gender: 'male' | 'female' | null;
  nickname: string | null;
};

/** Waiting for its egg, hatching it, or with it ready to open */
export type DaycareStage = 'breeding' | 'incubating' | 'ready';

/** `wins` of the `needed` battles of its stage */
export type DaycarePair = {
  id: number;
  /** The place it takes, from 1 */
  slot: number;
  parents: DaycareParent[];
  stage: DaycareStage;
  wins: number;
  needed: number;
};

/** Response of `GET /api/daycare` */
export type Daycare = {
  /** The couples that fit now */
  slots: number;
  maxSlots: number;
  pairs: DaycarePair[];
};

export type EggMove = { move: string; copyId: number };

/** What opening an egg gives. Each `From` is the copy of the parent the trait comes from */
export type Hatch = {
  copy: PokemonCopy;
  newSpecies: boolean;
  natureFrom: number;
  /** Null when the ability did not pass on */
  abilityFrom: number | null;
  eggMoves: EggMove[];
  daycare: Daycare;
};
