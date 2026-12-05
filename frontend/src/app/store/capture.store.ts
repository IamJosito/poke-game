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
import { CaptureService } from '../services/capture.service';
import { SessionStorageService } from '../services/session-storage.service';

type CaptureState = {
  /** Captures confirmed by the API during this session */
  savedIds: number[];
  savingIds: number[];
  saveError: TranslationKey | null;
  /** Releases confirmed by the API during this session */
  releasedIds: number[];
  releasingIds: number[];
  releaseError: TranslationKey | null;
};

const initialState: CaptureState = {
  savedIds: [],
  savingIds: [],
  saveError: null,
  releasedIds: [],
  releasingIds: [],
  releaseError: null,
};

export const CaptureStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => {
    const _service = inject(CaptureService);
    const _session = inject(SessionStorageService);
    return { _service, _session, _resource: _service.capturedIdsResource(_session.token) };
  }),
  withComputed(({ _resource, savedIds, releasedIds }) => ({
    capturedIds: computed(() => {
      const ids = new Set([...(_resource.hasValue() ? _resource.value() : []), ...savedIds()]);
      releasedIds().forEach((id) => ids.delete(id));
      return ids;
    }),
    loading: computed(() => _resource.isLoading()),
    loadError: computed((): TranslationKey | null =>
      _resource.error() ? 'errors.loadCaptures' : null,
    ),
  })),
  withMethods((store) => ({
    /** A Pokémon only counts as captured once the API has saved it */
    async capture(pokemonId: number): Promise<void> {
      const token = store._session.token();
      if (!token || store.capturedIds().has(pokemonId) || store.savingIds().includes(pokemonId)) {
        return;
      }

      patchState(store, ({ savingIds }) => ({
        savingIds: [...savingIds, pokemonId],
        saveError: null,
      }));

      try {
        await firstValueFrom(store._service.save(pokemonId));
        if (store._session.token() === token) {
          patchState(store, ({ savedIds, releasedIds }) => ({
            savedIds: [...savedIds, pokemonId],
            releasedIds: releasedIds.filter((id) => id !== pokemonId),
          }));
        }
      } catch {
        patchState(store, { saveError: 'errors.saveCapture' });
      } finally {
        patchState(store, ({ savingIds }) => ({
          savingIds: savingIds.filter((id) => id !== pokemonId),
        }));
      }
    },
    /** A Pokémon stays captured until the API has deleted it */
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
        await firstValueFrom(store._service.release(pokemonId));
        if (store._session.token() === token) {
          patchState(store, ({ savedIds, releasedIds }) => ({
            savedIds: savedIds.filter((id) => id !== pokemonId),
            releasedIds: [...releasedIds, pokemonId],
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
