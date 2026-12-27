import { HttpErrorResponse } from '@angular/common/http';
import { computed, effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';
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
import { modeOf, ongoingBattle } from '../Battle/ongoing-battle';
import { ChosenStarter, StarterChoice } from '../models/starter.model';
import { SessionStorageService } from '../services/session-storage.service';
import { StarterService } from '../services/starter.service';
import { CaptureStore } from './capture.store';

export const STARTER_PAGE = '/starter';

/** A page waits this long to know whether there is a starter to choose; then it opens anyway */
export const STARTER_WAIT_MS = 3000;

/** What stays open to an account that has not chosen its starter */
const OPEN = /^\/(starter|settings|admin|login|register)(?:[/?#]|$)/;

/** Whether an address is out of the game until the starter is chosen: a battle left halfway is not */
export function needsStarter(url: string): boolean {
  if (OPEN.test(url)) {
    return false;
  }
  const [path, query] = url.split('#')[0].split('?');
  const asked = new URLSearchParams(query);
  const mode = modeOf(asked.get('mode'));
  // The Arcade has no zones
  const zone = mode === 'arcade' ? null : asked.get('zone') || null;
  return path !== '/battle' || !ongoingBattle(mode, zone);
}

type StarterState = {
  /** What the server said, and of which session */
  known: { token: string; choice: StarterChoice } | null;
};

const initialState: StarterState = { known: null };

/**
 * The starter of the account, which is chosen once. Until it is, any page of the game leads to the
 * stage where it is chosen; a visitor has none.
 */
export const StarterStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(StarterService),
    _session: inject(SessionStorageService),
    _captures: inject(CaptureStore),
    _router: inject(Router),
    _asking: { token: '', answer: Promise.resolve() },
  })),
  withComputed(({ known, _session }) => ({
    /** Whether the starter is chosen; null while it is not known, and without an account */
    chosen: computed((): boolean | null => {
      const answer = known();
      return answer && answer.token === _session.token() ? answer.choice.chosen : null;
    }),
    options: computed(() => known()?.choice.options ?? []),
  })),
  withComputed(({ chosen }) => ({
    /** There is a starter to choose */
    pending: computed(() => chosen() === false),
  })),
  withMethods((store) => {
    async function ask(token: string): Promise<void> {
      try {
        const choice = await firstValueFrom(store._service.choice());
        // An answer that left before the starter was chosen does not take it back
        if (store._session.token() === token && !store.chosen()) {
          patchState(store, { known: { token, choice } });
        }
      } catch {
        // The next page asks again
      }
    }

    /** Asks once at a time, however many pages want to know */
    function read(): Promise<void> {
      const token = store._session.token();
      if (!token) {
        return Promise.resolve();
      }
      if (store._asking.token !== token) {
        store._asking.token = token;
        store._asking.answer = ask(token).finally(() => {
          if (store._asking.token === token) {
            store._asking.token = '';
          }
        });
      }
      return store._asking.answer;
    }

    return {
      /** Whether the starter is chosen, once it is known; null if it takes too long or cannot be */
      async whenKnown(): Promise<boolean | null> {
        if (store._session.token() && store.chosen() === null) {
          let timer: ReturnType<typeof setTimeout> | undefined;
          const late = new Promise<void>((resolve) => {
            timer = setTimeout(resolve, STARTER_WAIT_MS);
          });
          await Promise.race([read(), late]);
          clearTimeout(timer);
        }
        return store.chosen();
      },
      /** Asks again: an admin who resets the account leaves it without a starter */
      async refresh(): Promise<void> {
        patchState(store, initialState);
        await read();
      },
      /**
       * Chooses that one, for good. Answers what the server gave, `already` when there was one, from
       * another tab, or null when it failed and can be tried again.
       */
      async choose(pokemonId: number): Promise<ChosenStarter | 'already' | null> {
        const token = store._session.token();
        const settle = () => {
          if (token && store._session.token() === token) {
            const choice = { chosen: true, options: store.options() };
            patchState(store, { known: { token, choice } });
            store._captures.reload();
          }
        };
        try {
          const starter = await firstValueFrom(store._service.choose(pokemonId));
          settle();
          return starter;
        } catch (error) {
          if (error instanceof HttpErrorResponse && error.status === 409) {
            settle();
            return 'already';
          }
          return null;
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      // The guard leads every page to the stage; this one, the page that opened before the answer came
      effect(() => {
        if (store.pending()) {
          untracked(() => {
            const router = store._router;
            if (router.navigated && !router.getCurrentNavigation() && needsStarter(router.url)) {
              void router.navigateByUrl(STARTER_PAGE);
            }
          });
        }
      });
    },
  }),
);
