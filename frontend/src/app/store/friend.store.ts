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
import { firstValueFrom, forkJoin } from 'rxjs';
import { TranslationKey } from '../i18n/translations';
import { Friend, FriendRequest } from '../models/friend.model';
import { FriendService } from '../services/friend.service';
import { SessionStorageService } from '../services/session-storage.service';
import { SoundService } from '../sound/sound.service';

/** How many friends anyone can have, until the server says it */
export const FRIEND_LIMIT = 50;

type FriendState = {
  friends: Friend[];
  limit: number;
  /** The friend requests to answer, the oldest first */
  requests: FriendRequest[];
  /** Everything that waits for an answer, for the badge */
  pending: number;
  /** Whether the server has said who the friends are, or could not be asked */
  status: 'loading' | 'loaded' | 'failed';
  /** The request being answered */
  answering: number | null;
  /** Why a request could not be accepted or rejected */
  answerError: { requestId: number; key: TranslationKey } | null;
};

const initialState: FriendState = {
  friends: [],
  limit: FRIEND_LIMIT,
  requests: [],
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
};

function errorKey(error: unknown): TranslationKey {
  const code = error instanceof HttpErrorResponse ? error.error?.code : null;
  return CODE_ERRORS[code] ?? 'friends.failed';
}

const isMissing = (error: unknown) => error instanceof HttpErrorResponse && error.status === 404;

/**
 * The friends of the account, who of them is online and the requests to answer. The notice stream
 * says when something changed, and everything is asked for again.
 */
export const FriendStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(FriendService),
    _session: inject(SessionStorageService),
    _sound: inject(SoundService),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
    /** The last time everything was asked for: an older answer that comes later is dropped */
    _asked: { last: 0 },
  })),
  withComputed(({ friends, limit }) => ({
    online: computed(() => friends().filter(({ online }) => online)),
    offline: computed(() => friends().filter(({ online }) => !online)),
    full: computed(() => friends().length >= limit()),
  })),
  withMethods((store) => {
    async function load(): Promise<void> {
      const token = store._session.token();
      if (!store._browser || !token) {
        return;
      }
      const asked = ++store._asked.last;
      const current = () => store._asked.last === asked && store._session.token() === token;
      try {
        const [{ friends, limit }, { friendRequests, count }] = await firstValueFrom(
          forkJoin([store._service.list(), store._service.inbox()]),
        );
        if (current()) {
          // What was already waiting when the page opened is not news
          if (store.status() === 'loaded' && count > store.pending()) {
            store._sound.play('friendNotice');
          }
          patchState(store, {
            friends,
            limit,
            requests: friendRequests,
            pending: count,
            status: 'loaded',
          });
        }
      } catch {
        // What was known stays on screen; the next signal of the stream asks again
        if (current() && store.status() !== 'loaded') {
          patchState(store, { status: 'failed' });
        }
      }
    }

    /** Accepts or rejects a request. One answered meanwhile in another browser is just gone */
    async function answer(requestId: number, accept: boolean): Promise<void> {
      if (store.answering() !== null) {
        return;
      }
      patchState(store, { answering: requestId, answerError: null });
      try {
        await firstValueFrom<unknown>(
          accept ? store._service.accept(requestId) : store._service.reject(requestId),
        );
      } catch (error) {
        if (!isMissing(error)) {
          patchState(store, { answerError: { requestId, key: errorKey(error) } });
        }
      }
      await load();
      patchState(store, { answering: null });
    }

    return {
      load,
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
      accept: (requestId: number) => answer(requestId, true),
      reject: (requestId: number) => answer(requestId, false),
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
