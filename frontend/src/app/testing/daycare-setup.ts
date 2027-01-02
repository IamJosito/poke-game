import { HttpTestingController } from '@angular/common/http/testing';
import { PokemonCopy } from '../models/capture.model';
import { COPIES_URL } from '../services/capture.service';
import { POKEMON_LIST_URL } from '../services/pokemon.service';
import { copyOf } from './captures';
import { pokemonListResponse } from './pokemon';

const SPECIES: Record<number, string> = {
  4: 'charmander',
  6: 'charizard',
  25: 'pikachu',
  29: 'nidoran-f',
  32: 'nidoran-m',
  81: 'magnemite',
  130: 'gyarados',
  132: 'ditto',
  144: 'articuno',
  147: 'dratini',
  172: 'pichu',
  201: 'unown',
};

/** The list of species with the names of those the daycare tests use */
export function daycareSpecies() {
  return pokemonListResponse(
    ...Array.from({ length: 650 }, (_, index) => SPECIES[index + 1] ?? `mon-${index + 1}`),
  );
}

/** A copy of the Box, in the slot of its id */
export function boxed(id: number, pokemonId: number, changes: Partial<PokemonCopy> = {}) {
  return copyOf({ id, pokemonId, slot: id, ...changes });
}

/** Answers the list of species and the copies that are waiting, whichever are */
export function flushLists(http: HttpTestingController, copies: PokemonCopy[] = []): void {
  http.match(POKEMON_LIST_URL).forEach((request) => request.flush(daycareSpecies()));
  http
    .match(COPIES_URL)
    .filter((request) => !request.cancelled)
    .forEach((request) => request.flush({ copies, boxSize: 30, boxes: 40 }));
}
