import { HttpTestingController } from '@angular/common/http/testing';
import { PokemonCopy } from '../models/capture.model';
import { OwnedHeldItem } from '../models/held-item.model';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { HELD_ITEMS_URL } from '../services/held-item.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { copyOf } from './captures';
import { pokemonListResponse } from './pokemon';

/** Bulbasaur and Ivysaur in the team, and Venusaur in the Boxes */
export const TRIO: PokemonCopy[] = [
  copyOf({ id: 1, pokemonId: 1, level: 60, box: null, slot: null, teamSlot: 0 }),
  copyOf({ id: 2, pokemonId: 2, level: 32, box: null, slot: null, teamSlot: 1, nickname: 'Ivy' }),
  copyOf({ id: 3, pokemonId: 3, level: 45 }),
];

/** What the server would say the trainer has: the holders of `copies`, and `bag`, which nobody holds */
export function heldItemsOf(
  copies: readonly PokemonCopy[],
  bag: Record<string, number> = {},
): { items: OwnedHeldItem[] } {
  const ids = new Set([...copies.flatMap(({ heldItem }) => heldItem ?? []), ...Object.keys(bag)]);
  return {
    items: [...ids].map((id) => ({
      id,
      quantity: bag[id] ?? 0,
      copyIds: copies.filter(({ heldItem }) => heldItem === id).map((copy) => copy.id),
    })),
  };
}

/** Answers every request for the copies, the species and the items to hold that is waiting */
export function flushHeldItems(
  http: HttpTestingController,
  copies: readonly PokemonCopy[] = [],
  bag: Record<string, number> = {},
): void {
  http
    .match(FIRST_GENERATION_URL)
    .forEach((request) => request.flush(pokemonListResponse('bulbasaur', 'ivysaur', 'venusaur')));
  http.match(CAPTURES_URL).forEach((request) => request.flush({ captures: [] }));
  http
    .match(COPIES_URL)
    .forEach((request) => request.flush({ copies: [...copies], boxSize: 30, boxes: 40 }));
  http.match(HELD_ITEMS_URL).forEach((request) => request.flush(heldItemsOf(copies, bag)));
}
