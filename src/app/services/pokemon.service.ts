import { httpResource, HttpResourceRef } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { NamedApiResourceList } from '../models/pokeapi.model';
import { Pokemon } from '../models/pokemon.model';
import { toPokemonList } from '../transformer/pokemon.transformer';

export const FIRST_GENERATION_URL = 'https://pokeapi.co/api/v2/pokemon?limit=151';

@Injectable({ providedIn: 'root' })
export class PokemonService {
  /** Must be called from an injection context. The request starts on its own. */
  firstGenerationResource(): HttpResourceRef<Pokemon[]> {
    return httpResource(() => FIRST_GENERATION_URL, {
      defaultValue: [],
      parse: (response) => toPokemonList(response as NamedApiResourceList),
    });
  }
}
