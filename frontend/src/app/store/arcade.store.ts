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
import { FinishedGame, Ranking } from '../models/arcade.model';
import { ArcadeService } from '../services/arcade.service';
import { SessionStorageService } from '../services/session-storage.service';
import { WalletStore } from './wallet.store';

type ArcadeState = {
  ranking: Ranking | null;
  /** Captures of the game being played, which it pays when it ends */
  gameCaptures: number;
  loading: boolean;
  error: TranslationKey | null;
};

const initialState: ArcadeState = { ranking: null, gameCaptures: 0, loading: false, error: null };

/**
 * The arcade ranking, which only exists for a logged in user and in the browser, and the games,
 * which pay when they end: when a Pokémon gets away or the player leaves.
 */
export const ArcadeStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(ArcadeService),
    _session: inject(SessionStorageService),
    _wallet: inject(WalletStore),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
  })),
  withMethods((store) => {
    /**
     * Ends the game: the server counts what an account caught, and works out the pay of the
     * captures a visitor counted here. Nothing to pay for a game without captures.
     */
    async function endGame(send: () => Observable<FinishedGame>): Promise<void> {
      const captures = store.gameCaptures();
      patchState(store, { gameCaptures: 0 });
      if (!store._session.token()) {
        if (captures > 0) {
          await store._wallet.guestArcade(captures);
        }
        return;
      }
      try {
        store._wallet.receive(await firstValueFrom(send()));
      } catch {
        // The server keeps the captures it did not pay, for the next game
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
      /** Counts a capture of the arcade. If it fails the ranking just misses one: nothing to tell */
      async registerCapture(): Promise<void> {
        patchState(store, ({ gameCaptures }) => ({ gameCaptures: gameCaptures + 1 }));
        if (store._session.token()) {
          await firstValueFrom(store._service.registerCapture()).catch(() => undefined);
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
