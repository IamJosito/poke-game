import { HttpTestingController } from '@angular/common/http/testing';
import { Board, Mine, PickaxeId } from '../models/mine.model';
import { INVENTORY_URL } from '../services/inventory.service';
import { MINE_URL } from '../services/mine.service';
import { WALLET_URL } from '../services/wallet.service';
import { inventoryOf, settle } from './inventory';

const PICKAXES: PickaxeId[] = ['wood', 'copper', 'iron', 'gold', 'diamond', 'fragment'];

/** A small rock with a mineral of one cell in each of its two first columns */
export function boardOf(changes: Partial<Board> = {}): Board {
  return {
    columns: 4,
    rows: 2,
    hardness: [1, 2, 3, 1, 1, 1, 1, 1],
    minerals: [
      { itemId: 'gold', x: 0, y: 0, width: 1, height: 1 },
      { itemId: 'iron', x: 1, y: 0, width: 1, height: 1 },
    ],
    clicks: 0,
    maxClicks: 3,
    ...changes,
  };
}

/** A full mine with the wooden and the copper pickaxes, the latter equipped */
export function mineOf(changes: Partial<Mine> = {}): Mine {
  return {
    energy: 100,
    maxEnergy: 100,
    energyCost: 5,
    energyRegen: 25,
    secondsToNext: 0,
    refillSeconds: 600,
    pickaxes: PICKAXES.map((id, level) => ({
      id,
      price: level * 1000,
      materials: level ? [{ itemId: 'iron', quantity: 20 }] : [],
      owned: level < 2,
    })),
    equipped: 'copper',
    odds: [
      { itemId: 'copper', percent: 44, discovered: true },
      { itemId: 'gold', percent: 1, discovered: false },
    ],
    expedition: null,
    ...changes,
  };
}

/** Answers what the frame of the page asks for, which the requests of the mine queue behind */
export async function flushFrame(http: HttpTestingController): Promise<void> {
  await settle();
  http.match(INVENTORY_URL).forEach((request) => request.flush(inventoryOf()));
  http.match(WALLET_URL).forEach((request) => request.flush({ pokedollars: 0, shinyTokens: 0 }));
  await settle();
}

/** Answers the request for the mine of the account */
export async function flushMine(
  http: HttpTestingController,
  changes: Partial<Mine> = {},
): Promise<void> {
  await settle();
  http.expectOne(MINE_URL).flush(mineOf(changes));
  await settle();
}
