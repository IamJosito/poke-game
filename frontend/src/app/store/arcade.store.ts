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
import { firstValueFrom, Observable } from 'rxjs';
import { TranslationKey } from '../i18n/translations';
import { ArcadeResult, Ranking } from '../models/arcade.model';
import { ArcadeService } from '../services/arcade.service';
import { SessionStorageService } from '../services/session-storage.service';
import { ReputationStore } from './reputation.store';
import { WalletStore } from './wallet.store';

type ArcadeState = {
  ranking: Ranking | null;
  /** Captures of the game being played; each one pays until the game reaches the most it pays */
  gameCaptures: number;
  loading: boolean;
  error: TranslationKey | null;
};

const initialState: ArcadeState = { ranking: null, gameCaptures: 0, loading: false, error: null };

/**
 * The arcade ranking, which only exists for a logged in user and in the browser, and the games,
 * whose captures pay as they happen. A game ends when a Pokémon gets away or the player leaves.
 */
export const ArcadeStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(ArcadeService),
    _session: inject(SessionStorageService),
    _wallet: inject(WalletStore),
    _reputation: inject(ReputationStore),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
  })),
  withMethods((store) => {
    /** Ends the game, so the next one pays from its first capture; only an account tells the server */
    async function endGame(send: () => Observable<ArcadeResult>): Promise<void> {
      patchState(store, { gameCaptures: 0 });
      if (store._session.token()) {
        await firstValueFrom(send()).catch(() => undefined);
      }
    }

    return {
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
      /**
       * Counts a capture of the arcade, which pays at once: the server works out what for an
       * account and for a visitor. If it fails that capture is just missed: nothing to tell.
       */
      async registerCapture(pokemonId: number): Promise<void> {
        patchState(store, ({ gameCaptures }) => ({ gameCaptures: gameCaptures + 1 }));
        if (!store._session.token()) {
          await store._wallet.guestArcade(store.gameCaptures());
          return;
        }
        try {
          const answer = await firstValueFrom(store._service.registerCapture(pokemonId));
          store._wallet.receive(answer);
          store._reputation.receive(answer.reputation);
        } catch {
          // Offline: this capture is not counted
        }
      },
      /** A Pokémon got away, so the streak starts again and the game ends */
      registerEscape(): Promise<void> {
        return endGame(() => store._service.registerEscape());
      },
      /** The player left the game; only worth telling when something was caught in it */
      finishGame(): Promise<void> {
        if (!store.gameCaptures()) {
          return Promise.resolve();
        }
        return endGame(() => store._service.finish());
      },
    };
  }),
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
