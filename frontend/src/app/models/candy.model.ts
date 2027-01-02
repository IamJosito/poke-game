import { StatValues } from './capture.model';

/** The id of the Rare Candy in the inventory, the shop and the rewards */
export const RARE_CANDY = 'rare-candy';

/** The picture of PokeAPI of the Rare Candy */
export const CANDY_IMAGE =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/rare-candy.png';

/** An evolution still ahead of a copy: being a `from`, it turns into `pokemonId` once at `level` */
export type CandyEvolution = { copyId: number; level: number; from: number; pokemonId: number };

/** The answer of `GET /api/candies` */
export type Candies = {
  quantity: number;
  /** The copies a battle holds, which take none */
  battling: number[];
  evolutions: CandyEvolution[];
};

/**
 * Part of the way up, as the species `from`, which at `level` turns `into` another one, or into none
 * in the last part
 */
export type CandyStep = {
  fromLevel: number;
  level: number;
  from: number;
  into: number | null;
  /** What was left behind on evolving, as Shedinja */
  shed: number | null;
  before: StatValues;
  after: StatValues;
};

/** What the candies did to a copy; the answer of `POST /api/candies/use` */
export type UsedCandy = {
  copyId: number;
  /** What it ends as */
  pokemonId: number;
  /** One for each evolution, and one more for the levels after the last one */
  steps: CandyStep[];
  /** The candies left */
  quantity: number;
};
