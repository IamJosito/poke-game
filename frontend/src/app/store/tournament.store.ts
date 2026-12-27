import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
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
import { firstValueFrom } from 'rxjs';
import {
  Tournament,
  TournamentBracket,
  TournamentEnd,
  TournamentRun,
} from '../models/tournament.model';
import { SessionStorageService } from '../services/session-storage.service';
import { TournamentService } from '../services/tournament.service';

/** The place of the player in the bracket */
export const PLAYER_INDEX = 0;

type TournamentState = {
  /** As last told; null until it is */
  tournament: Tournament | null;
  failed: boolean;
  /**
   * What the bracket has to show happening: the `draw`, or the number of the round just won. Null once it
   * has been seen, and after a reload
   */
  news: 'draw' | number | null;
  /** How the last one was lost, until another one starts */
  loss: TournamentEnd | null;
};

const initialState: TournamentState = { tournament: null, failed: false, news: null, loss: null };

const codeOf = (failure: unknown): string =>
  (failure instanceof HttpErrorResponse && (failure.error as { code?: string } | null)?.code) || '';

/** Who the player fights in that round */
function rivalIn(bracket: TournamentBracket, round: number): number {
  const { one, two } = bracket[round - 1].find(
    (battle) => battle.one === PLAYER_INDEX || battle.two === PLAYER_INDEX,
  )!;
  return (one === PLAYER_INDEX ? two : one)!;
}

/** The run after winning a round that is not the last one */
function afterWin(run: TournamentRun, { round, bracket, earned }: TournamentEnd): TournamentRun {
  const lost = new Set(
    bracket
      .flat()
      .flatMap(({ one, two, winner }) => (winner === null ? [] : winner === one ? two : one)),
  );
  return {
    ...run,
    round: round + 1,
    bracket,
    earned,
    rival: rivalIn(bracket, round + 1),
    entrants: run.entrants.map((entrant) => ({ ...entrant, out: lost.has(entrant.index) })),
    battle: false,
  };
}

/** The Torneo Random of the account. What was known stays while it is asked for again */
export const TournamentStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(TournamentService),
    _session: inject(SessionStorageService),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
    _request: { last: 0 },
  })),
  withComputed(({ tournament }) => ({
    /** The one the player is in the middle of */
    run: computed(() => tournament()?.run ?? null),
  })),
  withMethods((store) => {
    /** What the server has just said of the run, over an answer that left before */
    function setRun(change: (run: TournamentRun | null) => TournamentRun | null): void {
      store._request.last++;
      const tournament = store.tournament();
      if (tournament) {
        patchState(store, { tournament: { ...tournament, run: change(tournament.run) } });
      }
    }

    async function load(): Promise<void> {
      const token = store._session.token();
      if (!store._browser || !token) {
        return;
      }
      const request = ++store._request.last;
      const current = () => store._session.token() === token && request === store._request.last;
      patchState(store, { failed: false });
      try {
        const tournament = await firstValueFrom(store._service.tournament());
        if (current()) {
          patchState(store, { tournament });
        }
      } catch {
        if (current()) {
          patchState(store, { failed: true });
        }
      }
    }

    function ended(end: TournamentEnd): void {
      if (end.won && !end.champion) {
        setRun((run) => run && afterWin(run, end));
        patchState(store, { news: end.round });
      } else {
        setRun(() => null);
        patchState(store, { news: null, loss: end.won ? null : end });
      }
    }

    return {
      /** Asks for it again; without an account there is none */
      load,
      /**
       * Draws another one. The answer is null once it is done, or the code of why it could not be:
       * «» when the server could not be asked
       */
      async start(): Promise<string | null> {
        let run: TournamentRun;
        try {
          run = await firstValueFrom(store._service.start());
        } catch (failure) {
          return codeOf(failure);
        }
        patchState(store, { news: 'draw', loss: null });
        if (store.tournament()) {
          setRun(() => run);
        } else {
          // Another one after a battle opened by its address: the rest is not known yet
          await load();
        }
        return null;
      },
      /** Leaves it; how it ended, or null when the server could not be told */
      async leave(): Promise<TournamentEnd | null> {
        try {
          const end = await firstValueFrom(store._service.leave());
          ended(end);
          return end;
        } catch (failure) {
          if (codeOf(failure) === 'NO_TOURNAMENT') {
            // It was already over, as in another tab
            await load();
          }
          return null;
        }
      },
      /** The battle of the round is halfway from now on, until it ends */
      fighting(): void {
        // Whatever was left to tell, as after going back from a result, is over
        patchState(store, { news: null, loss: null });
        setRun((run) => run && { ...run, battle: true });
      },
      /** What the end of a battle has changed, at once */
      ended,
      /** The bracket has shown what was new */
      seen(): void {
        patchState(store, { news: null });
      },
    };
  }),
  withHooks({
    onInit(store) {
      // Each account has its own
      let known = store._session.token();
      effect(() => {
        const token = store._session.token();
        if (token !== known) {
          known = token;
          untracked(() => patchState(store, initialState));
        }
      });
    },
  }),
);
