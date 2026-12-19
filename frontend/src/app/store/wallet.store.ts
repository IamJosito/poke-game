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
import { firstValueFrom, Observable, Subject } from 'rxjs';
import { EMPTY_WALLET, Earnings, GuestReward, Reward, Wallet } from '../models/wallet.model';
import { GuestProgressService } from '../services/guest-progress.service';
import { RequestQueue } from '../services/request-queue';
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
 * The money of the trainer: the one of the account, or the one kept in this browser without a
 * session. Every amount comes from the server; this only shows it and tells when it grows.
 */
export const WalletStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(WalletService),
    _session: inject(SessionStorageService),
    _guest: inject(GuestProgressService),
    _queue: inject(RequestQueue),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
    _earned: new Subject<Earnings>(),
  })),
  withProps(({ _earned }) => ({
    /** Fires each time something paid, for the coins to fly */
    earned: _earned.asObservable() as Observable<Earnings>,
  })),
  withComputed(({ balance, _session, _guest }) => ({
    wallet: computed((): Wallet => {
      if (_session.token()) {
        return balance() ?? EMPTY_WALLET;
      }
      const guest = _guest.wallet();
      return guest
        ? { pokedollars: guest.pokedollars, shinyTokens: guest.shinyTokens }
        : EMPTY_WALLET;
    }),
  })),
  withMethods((store) => {
    function announce(earned: Earnings): void {
      if (earnedSomething(earned)) {
        store._earned.next(earned);
      }
    }

    /** Keeps the new signed wallet of a visitor, unless they have logged in since */
    function keepGuest({ wallet, token }: GuestReward): void {
      if (!store._session.token()) {
        store._guest.setWallet({ ...wallet, token });
      }
    }

    /** Keeps the visitor's new wallet. If the server cannot be reached, nothing is paid */
    async function guestReward(
      request: () => Observable<GuestReward>,
    ): Promise<GuestReward | undefined> {
      if (!store._browser) {
        return;
      }
      try {
        const reward = await store._queue.run(async () => {
          const answer = await firstValueFrom(request());
          keepGuest(answer);
          return answer;
        });
        if (!store._session.token()) {
          announce(reward.earned);
        }
        return reward;
      } catch {
        // Offline: this one is not paid
        return undefined;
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
      /** What the server paid a visitor for a capture of the story mode, with their new wallet */
      receiveGuest(reward: GuestReward): void {
        keepGuest(reward);
        if (!store._session.token()) {
          announce(reward.earned);
        }
      },
      /**
       * A visitor caught a Pokémon in the arcade, the `captures`-th of the game; answers what the
       * next one pays, when the server could be asked
       */
      async guestArcade(captures: number): Promise<number | undefined> {
        const reward = await guestReward(() =>
          store._service.guestArcade(captures, store._guest.wallet()?.token ?? null),
        );
        return reward?.nextReward;
      },
      /**
       * The money earned without an account goes to the account of [token], once: a wallet the
       * server already added is dropped too. If the server cannot be reached it stays here, and the
       * next login tries again.
       */
      async importGuest(token: string): Promise<void> {
        const guest = store._guest.wallet();
        if (!guest) {
          return;
        }
        try {
          const { earned } = await store._queue.run(() =>
            firstValueFrom(
              store._service.importGuest(token, store._guest.wallet()?.token ?? guest.token),
            ),
          );
          store._guest.clearWallet();
          announce(earned);
        } catch (error) {
          if (error instanceof HttpErrorResponse && [400, 409].includes(error.status)) {
            store._guest.clearWallet();
          }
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
