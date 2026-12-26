import { HttpErrorResponse } from '@angular/common/http';
import { computed, effect, inject, Injector, untracked } from '@angular/core';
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
import {
  LiveCancelled,
  LiveErrorCode,
  LiveEvent,
  LiveInvitation,
  LiveTable,
  LiveTraded,
} from '../models/live-trade.model';
import { FriendService } from '../services/friend.service';
import { LanguageService } from '../services/language.service';
import { LiveConnection, LiveConnectionService } from '../services/live-connection.service';
import { SessionStorageService } from '../services/session-storage.service';
import { ToastService } from '../shared/Toast/toast.service';
import { SoundService } from '../sound/sound.service';
import { CaptureStore } from './capture.store';
import { FriendBattleStore } from './friend-battle.store';

type LiveTradeState = {
  /** The one to answer, until it is closed or its time runs out */
  invitation: LiveInvitation | null;
  /** The trades called off that have not been seen, the oldest first */
  cancelled: LiveCancelled[];
  /** What is on the table while in a room */
  table: LiveTable | null;
  /** The trade is done and its animation goes on */
  traded: LiveTraded | null;
  /** False while trying to come back to the room */
  connected: boolean;
  /** Why the last thing done in the room was not possible */
  error: TranslationKey | null;
  /** An invitation is being answered */
  answering: boolean;
};

const initialState: LiveTradeState = {
  invitation: null,
  cancelled: [],
  table: null,
  traded: null,
  connected: false,
  error: null,
  answering: false,
};

const INVITE_ERRORS: Record<string, TranslationKey> = {
  FRIEND_OFFLINE: 'friends.liveOffline',
  FRIEND_BUSY: 'friends.liveFriendBusy',
  BUSY: 'friends.liveBusy',
};

const ROOM_ERRORS: Partial<Record<LiveErrorCode, TranslationKey>> = {
  COPY_NOT_AVAILABLE: 'friends.copyNotAvailable',
  OFFER_CHANGED: 'friends.offerChanged',
};

/**
 * The trades with a friend who is there: the invitation, the room with what each one offers and how
 * it ended. The notice stream says when to ask for the situation; in the room, the live connection
 * tells everything and the server decides.
 */
export const LiveTradeStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps((_, injector = inject(Injector)) => ({
    _service: inject(FriendService),
    _connections: inject(LiveConnectionService),
    _session: inject(SessionStorageService),
    /** Only made when needed: every page can invite, but not every one asks for the captures */
    _captures: () => injector.get(CaptureStore),
    _toasts: inject(ToastService),
    _language: inject(LanguageService),
    _sound: inject(SoundService),
    /** The battles, whose situation comes with that of the trades */
    _battles: inject(FriendBattleStore),
    /** What has been closed or seen already: a later answer does not bring it back */
    _seen: new Set<string>(),
    /** The room this tab is in, or on its way to */
    _room: { id: null as string | null, connection: null as LiveConnection | null },
    /** The last time the situation was asked for: an older answer that comes later is dropped */
    _asked: { last: 0 },
  })),
  withComputed(({ table, traded }) => ({
    /** The room, or the animation that follows, is over the page */
    inside: computed(() => !!table() || !!traded()),
  })),
  withMethods((store) => {
    /** Out of the room, back to the page */
    function leaveRoom(): void {
      store._room.connection?.close();
      store._room.connection = null;
      store._room.id = null;
      patchState(store, { table: null, connected: false, error: null });
    }

    function lost(): void {
      const wasInside = store.inside();
      leaveRoom();
      if (wasInside) {
        store._toasts.error(store._language.translate('friends.liveLost'));
      }
    }

    function told(event: LiveEvent): void {
      switch (event.type) {
        case 'trade': {
          const { type: _, ...table } = event;
          patchState(store, { table });
          break;
        }
        case 'traded': {
          const { type: _, ...traded } = event;
          // The animation goes first, so the page does not show up in between
          patchState(store, { traded });
          leaveRoom();
          store._captures().reload();
          break;
        }
        case 'cancelled':
          leaveRoom();
          void load();
          break;
        case 'error':
          if (event.code === 'NO_ROOM') {
            lost();
          } else if (event.code === 'ALREADY_OPEN') {
            // Another tab is in it
            leaveRoom();
          } else {
            patchState(store, { error: ROOM_ERRORS[event.code] ?? 'friends.failed' });
            if (event.code === 'COPY_NOT_AVAILABLE') {
              // The Box on screen is old
              store._captures().reloadCopies();
            }
          }
          break;
      }
    }

    function enter(room: string): void {
      if (store._room.id !== null || store.traded()) {
        return;
      }
      store._room.id = room;
      store._room.connection = store._connections.enter(room, {
        event: told,
        connected: (connected) => patchState(store, { connected }),
        lost,
      });
    }

    async function load(): Promise<void> {
      const token = store._session.token();
      if (!token) {
        return;
      }
      const asked = ++store._asked.last;
      try {
        const { invitation, room, cancelled, battle, answers } = await firstValueFrom(
          store._service.liveSituation(),
        );
        if (store._asked.last !== asked || store._session.token() !== token) {
          return;
        }
        const unseen = cancelled.filter(({ id }) => !store._seen.has(id));
        const shown = new Set(store.cancelled().map(({ id }) => id));
        const fresh = unseen.some(({ id }) => !shown.has(id));
        const waiting = invitation && !store._seen.has(invitation.id) ? invitation : null;
        const answered = store._battles.hear(answers);
        if (fresh || answered || (waiting && waiting.id !== store.invitation()?.id)) {
          store._sound.play('friendNotice');
        }
        patchState(store, ({ cancelled: before }) => ({
          invitation: waiting,
          // Those on screen stay until they are closed, even if the server has forgotten them
          cancelled: [...before, ...unseen.filter(({ id }) => !shown.has(id))],
        }));
        if (room) {
          enter(room);
        }
        if (battle) {
          store._battles.enter(battle);
        }
      } catch {
        // The next signal of the stream asks again
      }
    }

    async function answer(send: (id: string) => Promise<void>): Promise<void> {
      const invitation = store.invitation();
      if (!invitation || store.answering()) {
        return;
      }
      patchState(store, { answering: true });
      try {
        await send(invitation.id);
        store._seen.add(invitation.id);
        patchState(store, { invitation: null });
      } catch (error) {
        if (error instanceof HttpErrorResponse && error.status === 404) {
          // Called off or answered meanwhile
          store._seen.add(invitation.id);
          patchState(store, { invitation: null });
          void load();
        } else {
          store._toasts.error(store._language.translate('friends.failed'));
        }
      }
      patchState(store, { answering: false });
    }

    return {
      load,
      /** Invites a friend; the error, or null when it went well */
      async invite(friendId: number): Promise<TranslationKey | null> {
        try {
          await firstValueFrom(store._service.inviteToTrade(friendId));
          return null;
        } catch (error) {
          const code = error instanceof HttpErrorResponse ? error.error?.code : null;
          return INVITE_ERRORS[code] ?? 'friends.failed';
        }
      },
      accept: () =>
        answer(async (id) => {
          const { room } = await firstValueFrom(store._service.acceptLiveTrade(id));
          enter(room);
        }),
      reject: () => answer((id) => firstValueFrom(store._service.rejectLiveTrade(id))),
      /** Out of sight, without answering */
      closeInvitation(): void {
        const invitation = store.invitation();
        if (invitation) {
          store._seen.add(invitation.id);
          patchState(store, { invitation: null });
        }
      },
      closeCancelled(id: string): void {
        store._seen.add(id);
        patchState(store, ({ cancelled }) => ({
          cancelled: cancelled.filter((trade) => trade.id !== id),
        }));
      },
      offer(copyId: number): void {
        patchState(store, { error: null });
        store._room.connection?.send({ type: 'offer', copyId });
      },
      /** What is on screen, and nothing that may have changed since */
      confirm(): void {
        const table = store.table();
        if (table) {
          patchState(store, { error: null });
          store._room.connection?.send({ type: 'confirm', revision: table.revision });
        }
      },
      /** Calls the trade off */
      cancel(): void {
        store._room.connection?.send({ type: 'cancel' });
        leaveRoom();
      },
      /** The animation was seen */
      finish(): void {
        patchState(store, { traded: null });
      },
      _reset(): void {
        store._asked.last++;
        leaveRoom();
        store._seen.clear();
        patchState(store, initialState);
      },
    };
  }),
  withHooks({
    onInit(store) {
      // The room belongs to the session
      let session = store._session.token();
      effect(() => {
        const token = store._session.token();
        if (token !== session) {
          session = token;
          untracked(() => store._reset());
        }
      });
    },
  }),
);
