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
import { firstValueFrom, Observable, Subject } from 'rxjs';
import { EMPTY_WALLET, Earnings, Reward, Wallet } from '../models/wallet.model';
import { SessionStorageService } from '../services/session-storage.service';
import { WalletService } from '../services/wallet.service';

type WalletState = {
  /** The balance of the account, once the server has said it */
  balance: Wallet | null;
  /** The balance is only asked for once a wallet is on screen */
  requested: boolean;
};

const initialState: WalletState = { balance: null, requested: false };

function earnedSomething({ pokedollars, shinyTokens }: Earnings): boolean {
  return pokedollars > 0 || shinyTokens > 0;
}

/**
 * The money of the account; a visitor has none. Every amount comes from the server; this only shows
 * it and tells when it grows.
 */
export const WalletStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(WalletService),
    _session: inject(SessionStorageService),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
    _earned: new Subject<Earnings>(),
  })),
  withProps(({ _earned }) => ({
    /** Fires each time something paid, for the coins to fly */
    earned: _earned.asObservable() as Observable<Earnings>,
  })),
  withComputed(({ balance, _session }) => ({
    wallet: computed((): Wallet => (_session.token() ? balance() : null) ?? EMPTY_WALLET),
  })),
  withMethods((store) => {
    function announce(earned: Earnings): void {
      if (earnedSomething(earned)) {
        store._earned.next(earned);
      }
    }

    /** Asks for the balance of the account */
    async function load(): Promise<void> {
      const token = store._session.token();
      if (!store._browser || !token || !store.requested()) {
        return;
      }
      try {
        const balance = await firstValueFrom(store._service.balance());
        if (store._session.token() === token) {
          patchState(store, { balance });
        }
      } catch {
        // Kept as it was: the next reward brings the balance anyway
      }
    }

    return {
      load,
      /** A wallet is on screen: its balance is asked for now and with each new session */
      show(): void {
        patchState(store, { requested: true });
      },
      /**
       * What the server paid the account, and its balance after it. An answer without them, from a
       * server older than the wallet, changes nothing.
       */
      receive({ earned, wallet }: Partial<Reward>): void {
        if (!store._session.token() || !wallet) {
          return;
        }
        patchState(store, { balance: wallet });
        if (earned) {
          announce(earned);
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      // Each session has its own wallet, asked for once one is on screen
      effect(() => {
        store._session.token();
        store.requested();
        untracked(() => {
          patchState(store, { balance: null });
          void store.load();
        });
      });
    },
  }),
);
