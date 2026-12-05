import { computed, inject } from '@angular/core';
import { signalStore, withComputed, withMethods, withProps } from '@ngrx/signals';
import { PokemonService } from '../services/pokemon.service';

export const PokemonStore = signalStore(
  { providedIn: 'root' },
  withProps(() => ({
    _resource: inject(PokemonService).firstGenerationResource(),
  })),
  withComputed(({ _resource }) => ({
    // Reading value() of a failed resource throws, so check hasValue() first
    pokemons: computed(() => (_resource.hasValue() ? _resource.value() : [])),
    loading: computed(() => _resource.isLoading()),
    error: computed(() => (_resource.error() ? 'Could not load the Pokémon list' : null)),
  })),
  withMethods(({ _resource }) => ({
    reload(): void {
      _resource.reload();
    },
  })),
);
