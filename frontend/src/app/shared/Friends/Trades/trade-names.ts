import { computed, inject, Injectable } from '@angular/core';
import { PokemonStore } from '../../../store/pokemon.store';

/** The names of the species, for what only knows their number */
@Injectable({ providedIn: 'root' })
export class SpeciesNames {
  private readonly pokemons = inject(PokemonStore).pokemons;
  private readonly names = computed(
    () => new Map(this.pokemons().map(({ id, displayName }) => [id, displayName])),
  );

  of(id: number): string {
    return this.names().get(id) ?? '';
  }
}
