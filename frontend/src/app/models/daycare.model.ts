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
  /** Only with the upgrade that gives one a week */
  mysteryEgg?: MysteryEgg | null;
};

/** To take, on its way, waiting for Monday, or with no species left to bring */
export type MysteryEggStage = 'available' | 'incubating' | 'ready' | 'waiting' | 'complete';

/** What it holds is only told once it is opened. Both figures are 0 while there is no egg */
export type MysteryEgg = { stage: MysteryEggStage; wins: number; needed: number };

export type EggMove = { move: string; copyId: number };

/** One that has just hatched. Each `From` is the copy of the parent the trait comes from */
export type Hatchling = {
  copy: PokemonCopy;
  newSpecies: boolean;
  /** Null for the mystery egg, which has no parents */
  natureFrom: number | null;
  /** Null when the ability did not pass on */
  abilityFrom: number | null;
  eggMoves: EggMove[];
};

/** What opening an egg gives, `twin` too when it brings two */
export type Hatch = Hatchling & {
  twin?: Hatchling | null;
  daycare: Daycare;
};
