import { TranslationKey } from '../i18n/translations';
import { computed, effect, inject, untracked } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { LEGENDARIES } from '../Minigames/CircleCatch/temper';
import { CaptureService } from '../services/capture.service';
import { SessionStorageService } from '../services/session-storage.service';

type CaptureState = {
  /** Copies left after each capture or release the API confirmed during this session */
  confirmedCounts: Record<number, number>;
  savingIds: number[];
  saveError: TranslationKey | null;
  releasingIds: number[];
  releaseError: TranslationKey | null;
};

const initialState: CaptureState = {
  confirmedCounts: {},
  savingIds: [],
  saveError: null,
  releasingIds: [],
  releaseError: null,
};

export const CaptureStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => {
    const _service = inject(CaptureService);
    const _session = inject(SessionStorageService);
    return { _service, _session, _resource: _service.capturedResource(_session.token) };
  }),
  withComputed(({ _resource, confirmedCounts }) => ({
    /** How many copies of each Pokémon the trainer has; the ones they have none of are left out */
    capturedCounts: computed(() => {
      const counts = new Map<number, number>();
      for (const { pokemonId, quantity } of _resource.hasValue() ? _resource.value() : []) {
        counts.set(pokemonId, quantity);
      }
      for (const [id, quantity] of Object.entries(confirmedCounts())) {
        counts.set(Number(id), quantity);
      }
      for (const [id, quantity] of counts) {
        if (quantity <= 0) {
          counts.delete(id);
        }
      }
      return counts;
    }),
    loading: computed(() => _resource.isLoading()),
    loadError: computed((): TranslationKey | null =>
      _resource.error() ? 'errors.loadCaptures' : null,
    ),
  })),
  withComputed(({ capturedCounts }) => ({
    capturedIds: computed((): ReadonlySet<number> => new Set(capturedCounts().keys())),
  })),
  withMethods((store) => ({
    /**
     * A Pokémon only counts as captured once the API has saved it, and then the answer is true.
     * Copies pile up, except for the legendary Pokémon, which are kept once.
     */
    async capture(pokemonId: number): Promise<boolean> {
      const token = store._session.token();
      if (
        !token ||
        store.savingIds().includes(pokemonId) ||
        (LEGENDARIES.includes(pokemonId) && store.capturedIds().has(pokemonId))
      ) {
        return false;
      }

      patchState(store, ({ savingIds }) => ({
        savingIds: [...savingIds, pokemonId],
        saveError: null,
      }));

      try {
        const { quantity } = await firstValueFrom(store._service.save(pokemonId));
        if (store._session.token() === token) {
          patchState(store, ({ confirmedCounts }) => ({
            confirmedCounts: { ...confirmedCounts, [pokemonId]: quantity },
          }));
        }
        return true;
      } catch {
        patchState(store, { saveError: 'errors.saveCapture' });
        return false;
      } finally {
        patchState(store, ({ savingIds }) => ({
          savingIds: savingIds.filter((id) => id !== pokemonId),
        }));
      }
    },
    /** Releases one copy, which stays until the API has released it */
    async release(pokemonId: number): Promise<void> {
      const token = store._session.token();
      if (
        !token ||
        !store.capturedIds().has(pokemonId) ||
        store.releasingIds().includes(pokemonId)
      ) {
        return;
      }

      patchState(store, ({ releasingIds }) => ({
        releasingIds: [...releasingIds, pokemonId],
        releaseError: null,
      }));

      try {
        const { quantity } = await firstValueFrom(store._service.release(pokemonId));
        if (store._session.token() === token) {
          patchState(store, ({ confirmedCounts }) => ({
            confirmedCounts: { ...confirmedCounts, [pokemonId]: quantity },
          }));
        }
      } catch {
        patchState(store, { releaseError: 'errors.release' });
      } finally {
        patchState(store, ({ releasingIds }) => ({
          releasingIds: releasingIds.filter((id) => id !== pokemonId),
        }));
      }
    },
    reload(): void {
      store._resource.reload();
    },
  })),
  withHooks({
    onInit(store) {
      // Captures belong to one user: forget the ones of the previous session
      effect(() => {
        store._session.token();
        untracked(() => patchState(store, initialState));
      });
    },
  }),
);
