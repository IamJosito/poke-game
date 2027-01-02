import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { computed, effect, inject, PLATFORM_ID, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import { filter, firstValueFrom, fromEvent } from 'rxjs';
import { ClaimedGift, DailyGiftStatus } from '../models/daily-gift.model';
import { DailyGiftService } from '../services/daily-gift.service';
import { SessionStorageService } from '../services/session-storage.service';
import { CandyStore } from './candy.store';
import { HeldItemStore } from './held-item.store';
import { InventoryStore } from './inventory.store';
import { WalletStore } from './wallet.store';

type DailyGiftState = {
  /** What the server said, of which session, and when its next day begins */
  status: (DailyGiftStatus & { token: string; expiresAt: number }) | null;
  /** The day the gift was closed without opening it: it waits until the app is entered again */
  dismissed: string | null;
  /** What came out of the gift, while it is on screen */
  gift: ClaimedGift | null;
  opening: boolean;
  /** The gift did not open, and can be tried again */
  failed: boolean;
  /** It had already been opened, elsewhere */
  taken: boolean;
};

const initialState: DailyGiftState = {
  status: null,
  dismissed: null,
  gift: null,
  opening: false,
  failed: false,
  taken: false,
};

/** The free gift of each day, only for accounts */
export const DailyGiftStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(DailyGiftService),
    _session: inject(SessionStorageService),
    _wallet: inject(WalletStore),
    _inventory: inject(InventoryStore),
    _heldItems: inject(HeldItemStore),
    _candies: inject(CandyStore),
    _router: inject(Router),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
  })),
  withComputed(({ status, dismissed, gift, taken, _session }) => ({
    /** There is a gift to open, or what came out of it is still to be seen */
    showing: computed(() => {
      const answer = status();
      if (!answer || answer.token !== _session.token()) {
        return false;
      }
      return !!gift() || taken() || (answer.available && answer.day !== dismissed());
    }),
  })),
  withMethods((store) => {
    const current = (token: string) => store._session.token() === token;

    async function check(): Promise<void> {
      const token = store._session.token();
      if (!store._browser || !token || store.opening() || store.gift() || store.taken()) {
        return;
      }
      try {
        const status = await firstValueFrom(store._service.status());
        // Not over a gift opened while the answer was on its way
        if (current(token) && !store.opening() && !store.gift()) {
          const expiresAt = Date.now() + status.secondsToNext * 1000;
          patchState(store, { status: { ...status, token, expiresAt } });
        }
      } catch {
        // Asked again with the next page
      }
    }

    function claimed(token: string): void {
      const status = store.status();
      if (status?.token === token) {
        patchState(store, { status: { ...status, available: false } });
      }
    }

    return {
      check,
      /** Asks again once the day it knows is over, or if it knows none */
      checkIfOver(): void {
        const status = store.status();
        if (!status || status.token !== store._session.token() || Date.now() >= status.expiresAt) {
          void check();
        }
      },
      async open(): Promise<void> {
        const token = store._session.token();
        if (!token || store.opening()) {
          return;
        }
        patchState(store, { opening: true, failed: false });
        try {
          const gift = await firstValueFrom(store._service.claim());
          if (!current(token)) {
            return;
          }
          claimed(token);
          patchState(store, { opening: false, gift });
          store._wallet.receive({
            wallet: gift.wallet,
            earned: { pokedollars: gift.money ?? 0, shinyTokens: 0, firstCaptureBonus: 0 },
          });
          // The berries are in the inventory, the rest with the items to hold
          void store._inventory.load();
          void store._heldItems.load();
          void store._candies.load();
        } catch (error) {
          if (!current(token)) {
            return;
          }
          if (error instanceof HttpErrorResponse && error.status === 409) {
            claimed(token);
            patchState(store, { opening: false, taken: true });
          } else {
            patchState(store, { opening: false, failed: true });
          }
        }
      },
      close(): void {
        if (store.opening()) {
          return;
        }
        patchState(store, {
          dismissed: store.status()?.day ?? null,
          gift: null,
          taken: false,
          failed: false,
        });
      },
    };
  }),
  withHooks({
    onInit(store) {
      // Each session has its own gift
      effect(() => {
        store._session.token();
        untracked(() => {
          patchState(store, initialState);
          void store.check();
        });
      });
      if (!store._browser) {
        return;
      }
      // A page left open past midnight asks again when it is used
      store._router.events
        .pipe(
          filter((event) => event instanceof NavigationEnd),
          takeUntilDestroyed(),
        )
        .subscribe(() => store.checkIfOver());
      fromEvent(document, 'visibilitychange')
        .pipe(
          filter(() => document.visibilityState === 'visible'),
          takeUntilDestroyed(),
        )
        .subscribe(() => store.checkIfOver());
    },
  }),
);
