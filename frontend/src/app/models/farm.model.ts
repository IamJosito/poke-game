import { Rarity } from '../Minigames/rarity';

/** One apricorn tree; `secondsLeft` is 0 once it can be collected */
export type FarmTree = { slot: number; itemId: string; secondsLeft: number };

/** A copy of the Box working in the farm */
export type FarmWorker = { copyId: number; pokemonId: number; shiny: boolean; rarity: Rarity };

/** Response of `GET /api/idle/farm` */
export type Farm = {
  trees: FarmTree[];
  workers: FarmWorker[];
  /** How long a tree takes to grow with these workers */
  secondsPerTree: number;
  maxWorkers: number;
};

/** Apricorns taken from a tree */
export type CollectedItem = { itemId: string; quantity: number };

/** What collecting gave and how the farm is after it */
export type Collection = { collected: CollectedItem[]; farm: Farm };
