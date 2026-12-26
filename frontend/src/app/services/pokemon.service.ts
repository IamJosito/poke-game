import { httpResource, HttpResourceRef } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { SPECIES_COUNT } from '../catalog/species';
import { NamedApiResourceList } from '../models/pokeapi.model';
import { Pokemon } from '../models/pokemon.model';
import { toPokemonList } from '../transformer/pokemon.transformer';

/** Every species of the game */
export const POKEMON_LIST_URL = `https://pokeapi.co/api/v2/pokemon?limit=${SPECIES_COUNT}`;

@Injectable({ providedIn: 'root' })
export class PokemonService {
  /** Must be called from an injection context. The request starts on its own. */
  listResource(): HttpResourceRef<Pokemon[]> {
    return httpResource(() => POKEMON_LIST_URL, {
      defaultValue: [],
      parse: (response) => toPokemonList(response as NamedApiResourceList),
    });
  }
}
