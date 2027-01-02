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
import { TranslationKey } from '../i18n/translations';
import { Candies, UsedCandy } from '../models/candy.model';
import { CandyService } from '../services/candy.service';
import { SessionStorageService } from '../services/session-storage.service';
import { CaptureStore } from './capture.store';

type CandyState = {
  /** What the server says; `null` until it answers */
  candies: Candies | null;
  /** Only asked for once something needs them */
  requested: boolean;
  using: boolean;
};

const initialState: CandyState = { candies: null, requested: false, using: false };

/** Why the server did not give the levels, by the code it answers */
const ERRORS: Record<string, TranslationKey> = {
  COPY_WORKING: 'candy.errorWorking',
  COPY_RESERVED: 'candy.errorReserved',
  COPY_IN_BATTLE: 'candy.errorBattle',
  MAX_LEVEL: 'candy.errorMaxLevel',
  LEVEL_LIMIT: 'candy.errorMaxLevel',
  NOT_ENOUGH_CANDIES: 'candy.errorNotEnough',
};

export type UseCandyOutcome = { used: UsedCandy } | { error: TranslationKey };

/** The Rare Candies of the account and what they do */
export const CandyStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(CandyService),
    _session: inject(SessionStorageService),
    _captures: inject(CaptureStore),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
  })),
  withComputed(({ candies }) => ({
    quantity: computed(() => candies()?.quantity ?? 0),
  })),
  withMethods((store) => {
    async function load(): Promise<void> {
      const session = store._session.token();
      if (!store._browser || !store.requested() || !session) {
        return;
      }
      try {
        const candies = await firstValueFrom(store._service.candies());
        if (store._session.token() === session) {
          patchState(store, { candies });
        }
      } catch {
        // Asked again the next time they are needed
      }
    }

    return {
      load,
      /** Something needs them: they are asked for now and with each new session */
      show(): void {
        if (store.requested()) {
          void load();
        } else {
          patchState(store, { requested: true });
        }
      },
      async use(copyId: number, quantity: number): Promise<UseCandyOutcome> {
        patchState(store, { using: true });
        try {
          const used = await firstValueFrom(store._service.use(copyId, quantity));
          patchState(store, ({ candies }) => ({
            candies: candies && { ...candies, quantity: used.quantity },
          }));
          // The copies have changed, and so has what is ahead of them
          store._captures.reload();
          void load();
          return { used };
        } catch (error) {
          const code = error instanceof HttpErrorResponse ? error.error?.code : undefined;
          // What made it refuse is shown from now on
          store._captures.reload();
          await load();
          return { error: ERRORS[code] ?? 'candy.errorFailed' };
        } finally {
          patchState(store, { using: false });
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      effect(() => {
        store._session.token();
        store.requested();
        untracked(() => {
          patchState(store, { candies: null });
          void store.load();
        });
      });
    },
  }),
);
