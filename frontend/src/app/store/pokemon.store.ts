import { TranslationKey } from '../i18n/translations';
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
    error: computed((): TranslationKey | null => (_resource.error() ? 'errors.loadPokemon' : null)),
  })),
  withMethods(({ _resource }) => ({
    reload(): void {
      _resource.reload();
    },
  })),
);
