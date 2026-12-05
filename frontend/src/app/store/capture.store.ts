import { computed, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { CaptureService } from '../services/capture.service';

type CaptureState = {
  /** Captures confirmed by the API during this session */
  savedIds: number[];
  savingIds: number[];
  saveError: string | null;
};

const initialState: CaptureState = { savedIds: [], savingIds: [], saveError: null };

export const CaptureStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => {
    const _service = inject(CaptureService);
    return { _service, _resource: _service.capturedIdsResource() };
  }),
  withComputed(({ _resource, savedIds }) => ({
    capturedIds: computed(
      () => new Set([...(_resource.hasValue() ? _resource.value() : []), ...savedIds()]),
    ),
    loadError: computed(() => (_resource.error() ? 'Could not load your captures' : null)),
  })),
  withMethods((store) => ({
    /** A Pokémon only counts as captured once the API has saved it */
    async capture(pokemonId: number): Promise<void> {
      if (store.capturedIds().has(pokemonId) || store.savingIds().includes(pokemonId)) {
        return;
      }

      patchState(store, ({ savingIds }) => ({
        savingIds: [...savingIds, pokemonId],
        saveError: null,
      }));

      try {
        await firstValueFrom(store._service.save(pokemonId));
        patchState(store, ({ savedIds }) => ({ savedIds: [...savedIds, pokemonId] }));
      } catch {
        patchState(store, { saveError: 'Could not save the capture' });
      } finally {
        patchState(store, ({ savingIds }) => ({
          savingIds: savingIds.filter((id) => id !== pokemonId),
        }));
      }
    },
    reload(): void {
      store._resource.reload();
    },
  })),
);
