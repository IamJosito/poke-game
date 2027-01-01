import { CollectedItem } from './farm.model';

/** A mineral buried under the cells of the rectangle that starts at column `x`, row `y` */
export type Mineral = { itemId: string; x: number; y: number; width: number; height: number };

/** The rock of an expedition by rows; `hardness` is the hits each cell still takes to open */
export type Board = {
  columns: number;
  rows: number;
  hardness: number[];
  minerals: Mineral[];
  clicks: number;
  /** The hits that bring the mine down */
  maxClicks: number;
  /** With the ore detector, a cell with a mineral under it */
  detected?: number | null;
};

export type PickaxeId = 'wood' | 'copper' | 'iron' | 'gold' | 'diamond' | 'fragment';

export type Pickaxe = {
  id: PickaxeId;
  price: number;
  materials: CollectedItem[];
  owned: boolean;
};

/** The chance of finding a material with the equipped pickaxe */
export type Odd = { itemId: string; percent: number; discovered: boolean };

/** Response of `GET /api/idle/mine` */
export type Mine = {
  energy: number;
  maxEnergy: number;
  energyCost: number;
  energyRegen: number;
  /** Until the next refill; 0 when full */
  secondsToNext: number;
  /** Between one refill and the next */
  refillSeconds: number;
  pickaxes: Pickaxe[];
  equipped: PickaxeId;
  odds: Odd[];
  expedition: Board | null;
};

export type EndReason = 'left' | 'collapsed' | 'cleared';

/** How an expedition ended and what was added to the bag */
export type ExpeditionResult = { reason: EndReason; collected: CollectedItem[] };

/** What a hit or leaving answers; `result` is set when the expedition ended */
export type ExpeditionAnswer = { mine: Mine; result: ExpeditionResult | null };

/** The shape of the board, one for big screens and one for phones */
export type BoardLayout = 'wide' | 'narrow';
