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
import { PlayerActivity } from '../shared/Friends/player-activity';
import { AuthStore } from './auth.store';
import { CaptureStore } from './capture.store';
import { FriendStore } from './friend.store';
import { HeldItemStore } from './held-item.store';
import { InventoryStore } from './inventory.store';
import { LiveTradeStore } from './live-trade.store';
import { PriceStore } from './price.store';
import { StarterStore } from './starter.store';
import { ShinyShopStore } from './shiny-shop.store';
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

const isAnswer = ({ kind }: Notice) => kind !== 'GIFT' && kind !== 'RESET';

/**
 * What an admin did to the account and what friends answered, told as soon as it happens: the
 * stream is open while there is a session, and a modal, or a toast for the answers, says what
 * changed, never over a minigame being played.
 */
export const NoticeStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(NoticeService),
    _session: inject(SessionStorageService),
    _auth: inject(AuthStore),
    _wallet: inject(WalletStore),
    _shinyShop: inject(ShinyShopStore),
    _inventory: inject(InventoryStore),
    _heldItems: inject(HeldItemStore),
    _captures: inject(CaptureStore),
    _prices: inject(PriceStore),
    _starter: inject(StarterStore),
    _friends: inject(FriendStore),
    _live: inject(LiveTradeStore),
    _activity: inject(GameActivity),
    _player: inject(PlayerActivity),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
    /** Already marked as read: an answer on its way does not bring them back */
    _read: new Set<number>(),
  })),
  withComputed(({ notices, _activity }) => ({
    next: computed(() => nextView(notices())),
    /** The answers of friends to show, the oldest first. A reset took away what they tell about */
    answers: computed(() =>
      _activity.playing() || notices().some(({ kind }) => kind === 'RESET')
        ? []
        : notices().filter(isAnswer),
    ),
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
          const known = new Set(store.notices().map(({ id }) => id));
          const unread = notices.filter(({ id }) => !store._read.has(id));
          patchState(store, { notices: unread });
          // An accepted trade has left another Pokémon in the Box
          if (unread.some((notice) => isAnswer(notice) && !known.has(notice.id))) {
            store._captures.reload();
          }
        }
      } catch {
        // The next signal of the stream, or the next reconnection, asks again
      }
    }

    /** What the notices changed shows in the rest of the app */
    function reloadAll(): void {
      void store._wallet.load();
      void store._shinyShop.reload();
      // A reset takes the upgrades that lower prices away
      void store._prices.load();
      void store._inventory.load();
      void store._heldItems.load();
      void store._auth.refresh();
      store._captures.reload();
    }

    /** The API may not hear it: then they are shown again with the next session */
    async function markRead(ids: number[]): Promise<void> {
      ids.forEach((id) => store._read.add(id));
      patchState(store, ({ notices }) => ({
        notices: notices.filter(({ id }) => !ids.includes(id)),
      }));
      try {
        await firstValueFrom(store._service.markRead(ids));
      } catch {
        // Nothing to undo: they were seen
      }
    }

    return {
      load,
      /** The answer of a friend was seen */
      closeAnswer: (id: number) => markRead([id]),
      /** The modal was closed: its notices are read, and what they changed is asked for again */
      async close(): Promise<void> {
        const shown = store.showing();
        if (!shown) {
          return;
        }
        patchState(store, { showing: null });
        await markRead(shown.notices.map(({ id }) => id));
        reloadAll();
        if (shown.kind === 'RESET') {
          // It took the starter away too
          void store._starter.refresh();
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      if (!store._browser) {
        return;
      }
      // Visitors have no stream, but they see prices too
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
              void store._live.load();
              // The server forgets it once the stream has been closed for a while
              void store._player.tell();
            },
            notice: () => void store.load(),
            prices: () => store._prices.refresh(),
            friends: () => void store._friends.load(),
            live: () => void store._live.load(),
            // Only the usual check of the session may log out
            rejected: () => void store._auth.refresh(),
          });
          void store.load();
        });
        onCleanup(() => store._service.stop());
      });
      // Friends see what the player is doing. The first one is told when the stream opens
      let told = store._player.current();
      effect(() => {
        const activity = store._player.current();
        if (activity !== told) {
          told = activity;
          if (untracked(store._session.token)) {
            void untracked(() => store._player.tell());
          }
        }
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
