import { HttpTestingController } from '@angular/common/http/testing';
import { Farm } from '../models/farm.model';
import { FARM_URL } from '../services/farm.service';
import { settle } from './inventory';

const ITEMS = ['red', 'blue', 'yellow', 'green', 'pink', 'white', 'black'];

/** Seven trees, the first two of them ready, and one Pokémon working */
export function farmOf(changes: Partial<Farm> = {}): Farm {
  return {
    trees: ITEMS.map((color, slot) => ({
      slot,
      itemId: `${color}-apricorn`,
      secondsLeft: slot < 2 ? 0 : slot * 100,
    })),
    workers: [{ copyId: 1, pokemonId: 1, shiny: false, rarity: 'rare' }],
    secondsPerTree: 2400,
    maxWorkers: 5,
    ...changes,
  };
}

/** Answers the request for the farm of the account */
export async function flushFarm(
  http: HttpTestingController,
  changes: Partial<Farm> = {},
): Promise<void> {
  await settle();
  http.expectOne(FARM_URL).flush(farmOf(changes));
  await settle();
}
