import { isPlatformBrowser } from '@angular/common';
import { computed, effect, inject, PLATFORM_ID, untracked } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import { firstValueFrom, Observable } from 'rxjs';
import { TranslationKey } from '../i18n/translations';
import type { Minigame } from '../Minigames/wild-encounter';
import { ArcadeEnd, GameSummary, Ranking } from '../models/arcade.model';
import { Earnings } from '../models/wallet.model';
import { ArcadeService } from '../services/arcade.service';
import { RequestQueue } from '../services/request-queue';
import { SessionStorageService } from '../services/session-storage.service';
import { REWARDS } from '../shared/Wallet/rewards';
import { ReputationStore } from './reputation.store';
import { WalletStore } from './wallet.store';

type ArcadeState = {
  /** The last ranking read of each minigame */
  rankings: Partial<Record<Minigame, Ranking>>;
  /** The minigame whose ranking is picked */
  rankingGame: Minigame;
  /** The minigames whose ranking is on its way */
  asking: Minigame[];
  error: TranslationKey | null;
  /** The minigame of the last game started */
  game: Minigame | null;
  /** Captures of the game being played; each one pays until the game reaches the most it pays */
  gameCaptures: number;
  /** What the next capture pays; 0 once the game has paid its most */
  nextReward: number;
  /** Best streak of the account in the minigame being played; null when it is not known */
  personalBest: number | null;
  newRecord: boolean;
  /** How the game that just ended went, until the next one starts or the player leaves */
  summary: GameSummary | null;
};

const newGame = {
  gameCaptures: 0,
  nextReward: REWARDS.arcadePerCapture as number,
  personalBest: null,
  newRecord: false,
  summary: null,
};

const initialState: ArcadeState = {
  ...newGame,
  rankings: {},
  rankingGame: 'circle',
  asking: [],
  error: null,
  game: null,
};

/**
 * The arcade rankings, which only exist for a logged in user and in the browser, and the games,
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
    _queue: inject(RequestQueue),
    /** How many games have been started or left, to drop the answers about an earlier one */
    _games: { current: 0 },
  })),
  withComputed(({ rankings, rankingGame, asking }) => ({
    ranking: computed((): Ranking | null => rankings()[rankingGame()] ?? null),
    loading: computed(() => asking().includes(rankingGame())),
  })),
  withMethods((store) => {
    /** The server gets what happens in the games in order: a capture never before its game */
    function inOrder<T>(request: () => Observable<T>): Promise<T> {
      return store._queue.run(() => firstValueFrom(request()));
    }

    /** Asks for the ranking again, keeping the last one on screen until the new one arrives */
    async function load(): Promise<void> {
      const token = store._session.token();
      const game = store.rankingGame();
      if (!store._browser || !token || store.asking().includes(game)) {
        return;
      }

      patchState(store, ({ asking }) => ({ asking: [...asking, game], error: null }));
      try {
        const ranking = await firstValueFrom(store._service.ranking(game));
        if (store._session.token() === token) {
          patchState(store, ({ rankings }) => ({ rankings: { ...rankings, [game]: ranking } }));
        }
      } catch {
        // Nothing to tell about a minigame that is no longer picked
        if (store.rankingGame() === game) {
          patchState(store, { error: 'errors.loadRanking' });
        }
      } finally {
        patchState(store, ({ asking }) => ({ asking: asking.filter((other) => other !== game) }));
      }
    }

    return {
      load,
      /** Picks the minigame whose ranking is shown */
      showRanking(game: Minigame): Promise<void> {
        patchState(store, { rankingGame: game, error: null });
        return load();
      },
      /** A new game of a minigame, which also becomes the one of the ranking */
      async startGame(game: Minigame): Promise<void> {
        const current = ++store._games.current;
        patchState(store, { ...newGame, game, rankingGame: game, error: null });
        if (!store._session.token()) {
          return;
        }
        try {
          const { nextReward, personalBest, newRecord } = await inOrder(() =>
            store._service.startGame(game),
          );
          if (store._games.current === current) {
            patchState(store, { nextReward, personalBest, newRecord });
          }
        } catch {
          // Offline: the game is played all the same
        }
      },
      /**
       * Counts a capture of the arcade, which pays at once: the server works out what for an
       * account and for a visitor. If it fails that capture is just missed: nothing to tell.
       */
      async registerCapture(pokemonId: number, ball?: string): Promise<Earnings | undefined> {
        const current = store._games.current;
        patchState(store, ({ gameCaptures }) => ({ gameCaptures: gameCaptures + 1 }));
        if (!store._session.token()) {
          const reward = await store._wallet.guestArcade(store.gameCaptures());
          const nextReward = reward?.nextReward;
          if (nextReward !== undefined && store._games.current === current) {
            patchState(store, { nextReward });
          }
          return reward?.earned;
        }
        try {
          const answer = await inOrder(() => store._service.registerCapture(pokemonId, ball));
          store._wallet.receive(answer);
          store._reputation.receive(answer.reputation);
          if (store._games.current === current) {
            const { nextReward, personalBest, newRecord } = answer;
            patchState(store, { nextReward, personalBest, newRecord });
          }
          return answer.earned;
        } catch {
          // Offline: this capture is not counted
          return undefined;
        }
      },
      /**
       * A Pokémon got away, so the streak starts again and the game ends. Its summary shows at once
       * with what is known here, and is completed with what the server says.
       */
      async registerEscape(): Promise<void> {
        const current = store._games.current;
        const captures = store.gameCaptures();
        patchState(store, {
          gameCaptures: 0,
          nextReward: REWARDS.arcadePerCapture,
          summary: {
            captures,
            earned: Math.min(captures * REWARDS.arcadePerCapture, REWARDS.arcadeMax),
            cap: REWARDS.arcadeMax,
            position: null,
            personalBest: store.personalBest(),
            newRecord: store.newRecord(),
          },
        });
        if (!store._session.token()) {
          return;
        }
        try {
          const answer: ArcadeEnd = await inOrder(() => store._service.registerEscape());
          store._wallet.receive({ wallet: answer.wallet });
          if (store._games.current === current) {
            const { captures, earned, cap, position, personalBest, newRecord } = answer;
            patchState(store, {
              personalBest,
              newRecord,
              summary: { captures, earned, cap, position, personalBest, newRecord },
            });
          }
        } catch {
          // Offline: the summary stays as this browser knows it
        }
      },
      /** The player left the game; only worth telling when something was caught in it */
      async finishGame(): Promise<void> {
        const captures = store.gameCaptures();
        store._games.current++;
        patchState(store, { gameCaptures: 0, summary: null });
        if (!captures || !store._session.token()) {
          return;
        }
        await inOrder(() => store._service.finish()).catch(() => undefined);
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
