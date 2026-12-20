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
import { Reputation } from '../models/reputation.model';
import { ReputationService } from '../services/reputation.service';
import { SessionStorageService } from '../services/session-storage.service';

type ReputationState = {
  /** The reputation of the account, once the server has said it; there is none without one */
  reputation: Reputation | null;
  /** It is only asked for once something that shows it is on screen */
  requested: boolean;
  /** Rewards reached and not claimed yet, for the notice of the title bar */
  pending: number;
};

const initialState: ReputationState = { reputation: null, requested: false, pending: 0 };

/**
 * The reputation of the trainer, which only exists with an account: a visitor has none, so nothing
 * is asked for or shown. Every point comes from the server; this only keeps what it says.
 */
export const ReputationStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(ReputationService),
    _session: inject(SessionStorageService),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
  })),
  withMethods((store) => {
    async function loadPending(): Promise<void> {
      const token = store._session.token();
      try {
        const { pending } = await firstValueFrom(store._service.rewards());
        if (store._session.token() === token) {
          patchState(store, { pending });
        }
      } catch {
        // Kept as it was: opening the dialog brings it too
      }
    }

    async function load(): Promise<void> {
      const token = store._session.token();
      if (!store._browser || !token || !store.requested()) {
        return;
      }
      try {
        const reputation = await firstValueFrom(store._service.reputation());
        if (store._session.token() === token) {
          patchState(store, { reputation });
          await loadPending();
        }
      } catch {
        // Kept as it was: the next capture brings it anyway
      }
    }

    return {
      load,
      /** Something that shows the reputation is on screen: it is asked for now and per session */
      show(): void {
        patchState(store, { requested: true });
      },
      /** The reputation a capture of the account answered with; a visitor's answer has none */
      receive(reputation: Reputation | undefined): void {
        if (store._session.token() && reputation) {
          const before = store.reputation();
          patchState(store, { reputation });
          // A new level has a new reward
          if (store.requested() && before && reputation.level > before.level) {
            void loadPending();
          }
        }
      },
      /** What the list of rewards says is left to claim */
      setPending(pending: number): void {
        patchState(store, { pending });
      },
      /** The streak of the story mode is lost. Only an account has one; a failure changes nothing */
      async resetStreak(): Promise<void> {
        if (!store._browser || !store._session.token()) {
          return;
        }
        try {
          await firstValueFrom(store._service.resetStreak());
        } catch {
          // Offline: the server keeps the streak it had
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      // Each session has its own reputation
      effect(() => {
        store._session.token();
        store.requested();
        untracked(() => {
          patchState(store, { reputation: null, pending: 0 });
          void store.load();
        });
      });
    },
  }),
);
