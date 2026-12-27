import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { computed, effect, inject, Injector, PLATFORM_ID, untracked } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import { firstValueFrom, forkJoin, Observable } from 'rxjs';
import { TranslationKey } from '../i18n/translations';
import {
  Friend,
  FriendGroup,
  FriendRequest,
  GiftOffer,
  OfferKind,
  ReceivedPokemon,
  SentOffer,
  TradeOffer,
} from '../models/friend.model';
import { Challenge } from '../models/friend-battle.model';
import { FriendService } from '../services/friend.service';
import { RequestQueue } from '../services/request-queue';
import { SessionStorageService } from '../services/session-storage.service';
import { CaptureStore } from './capture.store';
import { SoundService } from '../sound/sound.service';

/** How many friends anyone can have, until the server says it */
export const FRIEND_LIMIT = 50;

/** How many groups anyone can make, without «General». The server has the last word */
export const GROUP_LIMIT = 10;

/** Something of the inbox, received or sent */
export type InboxItem = { kind: 'requests' | OfferKind; id: number };

type FriendState = {
  friends: Friend[];
  limit: number;
  /** The groups of the player, in order and without «General» */
  groups: FriendGroup[];
  /** The friend requests to answer, the oldest first */
  requests: FriendRequest[];
  trades: TradeOffer[];
  gifts: GiftOffer[];
  /** The trades and gifts that friends have not answered */
  sent: SentOffer[];
  /** The battles that friends ask for */
  challenges: Challenge[];
  /** Everything that waits for an answer, for the badge */
  pending: number;
  /** Whether the server has said who the friends are, or could not be asked */
  status: 'loading' | 'loaded' | 'failed';
  /** What is being answered or cancelled */
  answering: InboxItem | null;
  /** Why it could not be */
  answerError: (InboxItem & { key: TranslationKey }) | null;
};

const initialState: FriendState = {
  friends: [],
  limit: FRIEND_LIMIT,
  groups: [],
  requests: [],
  trades: [],
  gifts: [],
  sent: [],
  challenges: [],
  pending: 0,
  status: 'loading',
  answering: null,
  answerError: null,
};

/** What happened when adding someone: asked, friends already because they had asked first, or why not */
export type AddFriendOutcome =
  { kind: 'requested' | 'friends'; username: string } | { kind: 'error'; key: TranslationKey };

const CODE_ERRORS: Record<string, TranslationKey> = {
  ALREADY_FRIENDS: 'friends.alreadyFriends',
  FRIEND_LIMIT: 'friends.limitReached',
  OTHER_FRIEND_LIMIT: 'friends.otherLimitReached',
  COPY_NOT_AVAILABLE: 'friends.copyNotAvailable',
  BOXES_FULL: 'friends.boxesFull',
  LAST_POKEMON: 'friends.lastPokemon',
  GROUP_NAME_TAKEN: 'friends.groupTaken',
  GROUP_LIMIT: 'friends.groupLimit',
};

function errorKey(error: unknown): TranslationKey {
  const code = error instanceof HttpErrorResponse ? error.error?.code : null;
  return CODE_ERRORS[code] ?? 'friends.failed';
}

/** Which offers there are, to know when they change */
const idsOf = (offers: SentOffer[]) => offers.map(({ id }) => id).join();

const isMissing = (error: unknown) => error instanceof HttpErrorResponse && error.status === 404;

/**
 * The friends of the account, who of them is online, what waits for an answer and what was sent. The
 * notice stream says when something changed, and everything is asked for again.
 */
export const FriendStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps((_, injector = inject(Injector)) => ({
    _service: inject(FriendService),
    _session: inject(SessionStorageService),
    /** Only made when needed: every page has the friends, but not every one asks for the captures */
    _captures: () => injector.get(CaptureStore),
    _sound: inject(SoundService),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
    /** The last time everything was asked for: an older answer that comes later is dropped */
    _asked: { last: 0 },
    /** The friends being moved, in the order it was done: the list on screen already has them there */
    _moves: { waiting: 0, queue: new RequestQueue() },
  })),
  withComputed(({ friends, limit, groups }) => ({
    full: computed(() => friends().length >= limit()),
    groupsFull: computed(() => groups().length >= GROUP_LIMIT),
  })),
  withMethods((store) => {
    async function load(): Promise<void> {
      const token = store._session.token();
      // After the last move everything is asked for again
      if (!store._browser || !token || store._moves.waiting) {
        return;
      }
      const asked = ++store._asked.last;
      const current = () => store._asked.last === asked && store._session.token() === token;
      try {
        const [
          { friends, limit, groups },
          { friendRequests, trades, gifts, sent, challenges, count },
        ] = await firstValueFrom(forkJoin([store._service.list(), store._service.inbox()]));
        if (current()) {
          const before = idsOf(store.sent());
          const known = store.status() === 'loaded';
          // What was already waiting when the page opened is not news
          if (known && count > store.pending()) {
            store._sound.play('friendNotice');
          }
          patchState(store, {
            friends,
            limit,
            groups,
            requests: friendRequests,
            trades,
            gifts,
            sent,
            challenges,
            pending: count,
            status: 'loaded',
          });
          // What is sent is reserved in the Box, and what is not any more is free or gone
          if (known && idsOf(sent) !== before) {
            store._captures().reload();
          }
        }
      } catch {
        // What was known stays on screen; the next signal of the stream asks again
        if (current() && store.status() !== 'loaded') {
          patchState(store, { status: 'failed' });
        }
      }
    }

    /**
     * Answers or cancels something of the inbox, one at a time. One answered meanwhile in another
     * browser is just gone. The answer of the server, or null when it did not go well.
     */
    async function answer<T>(item: InboxItem, send: () => Observable<T>): Promise<T | null> {
      if (store.answering() !== null) {
        return null;
      }
      patchState(store, { answering: item, answerError: null });
      let result: T | null = null;
      try {
        result = await firstValueFrom(send());
      } catch (error) {
        if (!isMissing(error)) {
          patchState(store, { answerError: { ...item, key: errorKey(error) } });
        }
      }
      await load();
      patchState(store, { answering: null });
      return result;
    }

    /** Accepting brings a copy to the Boxes */
    async function receive(
      item: InboxItem,
      send: () => Observable<ReceivedPokemon>,
    ): Promise<ReceivedPokemon | null> {
      const received = await answer(item, send);
      if (received) {
        store._captures().reload();
      }
      return received;
    }

    /** Sends a copy to a friend; the error, or null when it went well */
    async function sendOffer(send: () => Observable<SentOffer>): Promise<TranslationKey | null> {
      try {
        await firstValueFrom(send());
      } catch (error) {
        // The Box on screen may be old
        store._captures().reloadCopies();
        return errorKey(error);
      }
      await load();
      return null;
    }

    /** Changes the groups; the error, or null when it went well */
    async function changeGroups(send: () => Observable<unknown>): Promise<TranslationKey | null> {
      let key: TranslationKey | null = null;
      try {
        await firstValueFrom(send());
      } catch (error) {
        key = errorKey(error);
        // It was deleted in another browser
        if (!isMissing(error)) {
          return key;
        }
      }
      await load();
      return key;
    }

    return {
      load,
      createGroup: (name: string) => changeGroups(() => store._service.createGroup(name)),
      renameGroup: (id: number, name: string) =>
        changeGroups(() => store._service.renameGroup(id, name)),
      deleteGroup: (id: number) => changeGroups(() => store._service.deleteGroup(id)),
      /** At once on screen, null for «General». False when the server did not take it, and it is undone */
      async moveTo(friendId: number, groupId: number | null): Promise<boolean> {
        patchState(store, ({ friends }) => ({
          friends: friends.map((friend) =>
            friend.id === friendId ? { ...friend, groupId } : friend,
          ),
        }));
        // An answer on its way does not know about it
        store._asked.last++;
        store._moves.waiting++;
        let moved = true;
        try {
          await store._moves.queue.run(() =>
            firstValueFrom(store._service.move(friendId, groupId)),
          );
        } catch {
          moved = false;
        }
        store._moves.waiting--;
        await load();
        return moved;
      },
      async add(username: string): Promise<AddFriendOutcome> {
        try {
          const { requested, friend } = await firstValueFrom(store._service.add(username));
          if (friend) {
            await load();
            return { kind: 'friends', username: friend.username };
          }
          return { kind: 'requested', username: requested ?? username };
        } catch (error) {
          return { kind: 'error', key: isMissing(error) ? 'friends.noSuchUser' : errorKey(error) };
        }
      },
      accept: (id: number) => answer({ kind: 'requests', id }, () => store._service.accept(id)),
      reject: (id: number) => answer({ kind: 'requests', id }, () => store._service.reject(id)),
      sendTrade: (friendId: number, copyId: number, pokemonId: number) =>
        sendOffer(() => store._service.sendTrade(friendId, copyId, pokemonId)),
      sendGift: (friendId: number, copyId: number) =>
        sendOffer(() => store._service.sendGift(friendId, copyId)),
      acceptTrade: (id: number, copyId: number) =>
        receive({ kind: 'trades', id }, () => store._service.acceptTrade(id, copyId)),
      acceptGift: (id: number) =>
        receive({ kind: 'gifts', id }, () => store._service.acceptGift(id)),
      rejectOffer: (kind: OfferKind, id: number) =>
        answer({ kind, id }, () => store._service.rejectOffer(kind, id)),
      cancelOffer: (kind: OfferKind, id: number) =>
        answer({ kind, id }, () => store._service.cancelOffer(kind, id)),
      /** The error of an item was seen, or is about something else now */
      clearAnswerError(): void {
        patchState(store, { answerError: null });
      },
      /** False when the server could not be told. One who was not a friend any more is gone too */
      async remove(friendId: number): Promise<boolean> {
        try {
          await firstValueFrom(store._service.remove(friendId));
        } catch (error) {
          if (!isMissing(error)) {
            return false;
          }
        }
        patchState(store, ({ friends }) => ({
          friends: friends.filter(({ id }) => id !== friendId),
        }));
        await load();
        return true;
      },
    };
  }),
  withHooks({
    onInit(store) {
      // Each session has its own friends
      let session = store._session.token();
      effect(() => {
        const token = store._session.token();
        if (token === session) {
          return;
        }
        session = token;
        untracked(() => {
          store._asked.last++;
          patchState(store, initialState);
        });
      });
    },
  }),
);
