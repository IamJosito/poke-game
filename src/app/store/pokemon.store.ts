import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { MinimumPokemon } from '../models/pokemon.model';
import { inject } from '@angular/core';
import { PokemonService } from '../services/pokemon.service';
import { toMinimumPokemon } from '../transformer/minimum-pokemon.transformer';

type PokemonState = {
  pokemons: MinimumPokemon[];
  loading: boolean;
  error: string | null;
};

const INITIAL_STATE: PokemonState = {
  pokemons: [],
  loading: false,
  error: null,
};

export const PokemonStore = signalStore(
  { providedIn: 'root' },
  withState(INITIAL_STATE),
  withMethods((store, pokemonService = inject(PokemonService)) => ({
    fetchMinimumPokemons() {
      if (store.loading()) {
        return;
      }

      patchState(store, { loading: true, error: null });

      pokemonService.getPokemons().subscribe({
        next: (response) => {
          patchState(store, { pokemons: toMinimumPokemon(response), loading: false });
        },
        error: () => {
          patchState(store, { loading: false, error: 'Could not load the pokemons. Try again.' });
        },
      });
    },
  })),
);
