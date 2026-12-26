import { HttpTestingController } from '@angular/common/http/testing';
import { EMPTY_INVENTORY, Inventory, Item } from '../models/inventory.model';
import { INVENTORY_URL } from '../services/inventory.service';

/** Plenty of the balls the tests throw */
export const PLENTY_OF_BALLS: Item[] = [
  { id: 'poke-ball', quantity: 50 },
  { id: 'great-ball', quantity: 5 },
  { id: 'quick-ball', quantity: 5 },
  { id: 'dusk-ball', quantity: 5 },
];

export function inventoryOf(changes: Partial<Inventory> = {}): Inventory {
  return { ...EMPTY_INVENTORY, pokeballs: PLENTY_OF_BALLS, ...changes };
}

/** Lets the queued requests of the inventory go out */
export async function settle(): Promise<void> {
  for (let turn = 0; turn < 5; turn++) {
    await Promise.resolve();
  }
}

/** Answers the request for the inventory of the account */
export async function flushInventory(
  http: HttpTestingController,
  changes: Partial<Inventory> = {},
): Promise<void> {
  await settle();
  http.expectOne(INVENTORY_URL).flush(inventoryOf(changes));
  await settle();
}
