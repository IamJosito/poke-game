import { isPlatformBrowser } from '@angular/common';
import { effect, inject, PLATFORM_ID, untracked } from '@angular/core';
import {
  patchState,
  signalStore,
  withHooks,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { TranslationKey } from '../i18n/translations';
import { Ranking } from '../models/arcade.model';
import { ArcadeService } from '../services/arcade.service';
import { SessionStorageService } from '../services/session-storage.service';

type ArcadeState = {
  ranking: Ranking | null;
  loading: boolean;
  error: TranslationKey | null;
};

const initialState: ArcadeState = { ranking: null, loading: false, error: null };

/** The arcade ranking, which only exists for a logged in user and in the browser */
export const ArcadeStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(ArcadeService),
    _session: inject(SessionStorageService),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
  })),
  withMethods((store) => ({
    /** Asks for the ranking again, keeping the last one on screen until the new one arrives */
    async load(): Promise<void> {
      const token = store._session.token();
      if (!store._browser || !token || store.loading()) {
        return;
      }

      patchState(store, { loading: true, error: null });
      try {
        const ranking = await firstValueFrom(store._service.ranking());
        if (store._session.token() === token) {
          patchState(store, { ranking });
        }
      } catch {
        patchState(store, { error: 'errors.loadRanking' });
      } finally {
        patchState(store, { loading: false });
      }
    },
    /** Counts a capture of the arcade. If it fails the ranking just misses one: nothing to tell */
    async registerCapture(): Promise<void> {
      if (store._session.token()) {
        await firstValueFrom(store._service.registerCapture()).catch(() => undefined);
      }
    },
    /** A Pokémon got away, so the streak starts again */
    async registerEscape(): Promise<void> {
      if (store._session.token()) {
        await firstValueFrom(store._service.registerEscape()).catch(() => undefined);
      }
    },
  })),
  withHooks({
    onInit(store) {
      // The ranking shows the place of one user: forget it with their session
      effect(() => {
        store._session.token();
        untracked(() => patchState(store, initialState));
      });
    },
  }),
);
