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
import { firstValueFrom } from 'rxjs';
import { GameActivity } from '../Minigames/game-activity';
import { Notice, NoticeView } from '../models/notice.model';
import { NoticeService } from '../services/notice.service';
import { SessionStorageService } from '../services/session-storage.service';
import { AuthStore } from './auth.store';
import { CaptureStore } from './capture.store';
import { FriendStore } from './friend.store';
import { InventoryStore } from './inventory.store';
import { PriceStore } from './price.store';
import { WalletStore } from './wallet.store';

type NoticeState = {
  /** The unread notices, the oldest first */
  notices: Notice[];
  /** The modal on screen; it keeps what it shows even if more notices arrive meanwhile */
  showing: NoticeView | null;
};

const initialState: NoticeState = { notices: [], showing: null };

/**
 * The next modal to show: a reset first, together with the gifts sent before it, which it took
 * away; or else every gift at once
 */
export function nextView(notices: readonly Notice[]): NoticeView | null {
  const reset = notices.map(({ kind }) => kind).lastIndexOf('RESET');
  if (reset >= 0) {
    return { kind: 'RESET', notices: notices.slice(0, reset + 1) };
  }
  const gifts = notices.filter(({ kind }) => kind === 'GIFT');
  return gifts.length ? { kind: 'GIFT', notices: gifts } : null;
}

/**
 * What an admin did to the account, told as soon as it happens: the stream is open while there is
 * a session, and a modal says what changed, never over a minigame being played.
 */
export const NoticeStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(NoticeService),
    _session: inject(SessionStorageService),
    _auth: inject(AuthStore),
    _wallet: inject(WalletStore),
    _inventory: inject(InventoryStore),
    _captures: inject(CaptureStore),
    _prices: inject(PriceStore),
    _friends: inject(FriendStore),
    _activity: inject(GameActivity),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
    /** Already marked as read: an answer on its way does not bring them back */
    _read: new Set<number>(),
  })),
  withComputed(({ notices }) => ({
    next: computed(() => nextView(notices())),
  })),
  withMethods((store) => {
    /** Asks for the unread notices of the session */
    async function load(): Promise<void> {
      const token = store._session.token();
      if (!store._browser || !token) {
        return;
      }
      try {
        const { notices } = await firstValueFrom(store._service.list());
        if (store._session.token() === token) {
          patchState(store, {
            notices: notices.filter(({ id }) => !store._read.has(id)),
          });
        }
      } catch {
        // The next signal of the stream, or the next reconnection, asks again
      }
    }

    /** What the notices changed shows in the rest of the app */
    function reloadAll(): void {
      void store._wallet.load();
      void store._inventory.load();
      void store._auth.refresh();
      store._captures.reload();
    }

    return {
      load,
      /** The modal was closed: its notices are read, and what they changed is asked for again */
      async close(): Promise<void> {
        const shown = store.showing();
        if (!shown) {
          return;
        }
        const ids = shown.notices.map(({ id }) => id);
        ids.forEach((id) => store._read.add(id));
        patchState(store, ({ notices }) => ({
          showing: null,
          notices: notices.filter(({ id }) => !ids.includes(id)),
        }));
        try {
          await firstValueFrom(store._service.markRead(ids));
        } catch {
          // Shown again with the next session if the API did not hear it
        }
        reloadAll();
      },
    };
  }),
  withHooks({
    onInit(store) {
      if (!store._browser) {
        return;
      }
      // Visitors have no stream, but they buy too
      void store._prices.load();
      // The stream belongs to the session: opened with each login, closed with the logout
      effect((onCleanup) => {
        const token = store._session.token();
        untracked(() => {
          store._read.clear();
          patchState(store, initialState);
          if (!token) {
            store._service.stop();
            return;
          }
          store._service.listen(token, {
            opened: () => {
              void store.load();
              // Prices may have changed while not listening
              store._prices.refresh();
              void store._friends.load();
            },
            notice: () => void store.load(),
            prices: () => store._prices.refresh(),
            friends: () => void store._friends.load(),
            // Only the usual check of the session may log out
            rejected: () => void store._auth.refresh(),
          });
          void store.load();
        });
        onCleanup(() => store._service.stop());
      });
      // A modal at a time, and none over a round of a minigame: it waits for the round to end
      effect(() => {
        const next = store.next();
        if (next && !store.showing() && !store._activity.playing()) {
          untracked(() => patchState(store, { showing: next }));
        }
      });
    },
  }),
);
