import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { computed, effect, inject, PLATFORM_ID, untracked } from '@angular/core';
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
import { filter, firstValueFrom } from 'rxjs';
import { TranslationKey } from '../i18n/translations';
import { BattleAction } from '../models/battle.model';
import {
  Challenge,
  ChallengeAnswer,
  FriendBattle,
  FriendBattleMode,
  WaitingBattle,
} from '../models/friend-battle.model';
import { LiveEvent } from '../models/live-trade.model';
import { FriendService } from '../services/friend.service';
import { LanguageService } from '../services/language.service';
import { LiveConnection, LiveConnectionService } from '../services/live-connection.service';
import { SessionStorageService } from '../services/session-storage.service';
import { ToastService } from '../shared/Toast/toast.service';
import { FriendStore } from './friend.store';

/** What was told of a battle, and when its turn ends, in the time of `performance.now()` */
export type ToldBattle = FriendBattle & { endsAt: number };

/**
 * A challenge being written, to a friend, or the even one of a friend being accepted. It outlives
 * its dialog: the teams are edited in another page, and it is there again on coming back.
 */
export type ChallengeDraft = {
  friendId: number | null;
  challengeId: string | null;
  /** The ones chosen so far */
  mode: FriendBattleMode | null;
  teamId: number | null;
  /** While the teams are being edited, the address to go back to */
  from: string | null;
};

/** The page of the teams, and where they are edited */
export const TEAMS_PATH = '/friends/teams';

type FriendBattleState = {
  /** The battle on screen, from the moment the server lets this tab in until it is closed */
  waiting: WaitingBattle | null;
  /** Everything told about it, in order: the screen takes longer to play it */
  told: ToldBattle[];
  /** False while trying to come back */
  connected: boolean;
  /** How many times the last thing done in it was refused, so it can be done again */
  refused: number;
  /** The answers of friends not seen yet, the oldest first */
  answers: ChallengeAnswer[];
  /** The notices of challenges that are not to be shown again */
  seen: string[];
  draft: ChallengeDraft | null;
  /** The teams were edited: the panel has to open again with the draft */
  returned: boolean;
  /** A challenge is being answered */
  answering: boolean;
  /** Why it could not be */
  error: { id: string; key: TranslationKey } | null;
};

const initialState: FriendBattleState = {
  waiting: null,
  told: [],
  connected: false,
  refused: 0,
  answers: [],
  seen: [],
  draft: null,
  returned: false,
  answering: false,
  error: null,
};

const ERRORS: Record<string, TranslationKey> = {
  FRIEND_OFFLINE: 'friends.liveOffline',
  FRIEND_BUSY: 'friends.challengeFriendBusy',
  BUSY: 'friends.challengeBusy',
  NO_TEAM: 'friends.challengeNoTeam',
  FRIEND_NO_TEAM: 'friends.challengeFriendNoTeam',
};

function errorKey(error: unknown): TranslationKey {
  const code = error instanceof HttpErrorResponse ? error.error?.code : null;
  return ERRORS[code] ?? 'friends.failed';
}

const isOver = (battle: FriendBattle | undefined) => battle?.view.phase === 'ENDED';

/**
 * The battles against a friend who is there: the challenges, sent and answered, and the battle
 * itself, which the server plays. It says which one to be in with the situation of the live trades.
 */
export const FriendBattleStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(FriendService),
    _friends: inject(FriendStore),
    _connections: inject(LiveConnectionService),
    _session: inject(SessionStorageService),
    _toasts: inject(ToastService),
    _language: inject(LanguageService),
    _router: inject(Router),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
    /** The battle this tab is in, or on its way to */
    _live: { room: null as string | null, connection: null as LiveConnection | null },
    /** The answers and the battles that are over for this tab: a later situation does not bring them back */
    _done: new Set<string>(),
  })),
  withComputed(({ waiting, seen, draft, _friends }) => ({
    inside: computed(() => waiting() !== null),
    /** The challenges whose notice is on screen */
    notices: computed(() =>
      _friends.challenges().filter(({ id, noticeMs }) => noticeMs > 0 && !seen().includes(id)),
    ),
    /** The friend being challenged, while the dialog is on screen */
    challenging: computed(() => {
      const open = draft();
      return open && open.from === null
        ? (_friends.friends().find(({ id }) => id === open.friendId) ?? null)
        : null;
    }),
    /** The even challenge being accepted, until it is called off or its dialog is closed */
    accepting: computed((): Challenge | null => {
      const open = draft();
      return open && open.from === null
        ? (_friends.challenges().find(({ id }) => id === open.challengeId) ?? null)
        : null;
    }),
  })),
  withMethods((store) => {
    function close(): void {
      store._live.connection?.close();
      store._live.connection = null;
    }

    /** Out of the battle, back to the page */
    function leave(): void {
      close();
      if (store._live.room) {
        store._done.add(store._live.room);
        store._live.room = null;
      }
      patchState(store, { waiting: null, told: [], connected: false });
    }

    /** Without a result: it did not begin, it could not be saved or the connection was lost */
    function lost(why: TranslationKey = 'friendBattle.lost'): void {
      if (isOver(store.told().at(-1))) {
        return;
      }
      leave();
      store._toasts.error(store._language.translate(why));
    }

    function told(event: LiveEvent): void {
      switch (event.type) {
        case 'waiting':
          patchState(store, { waiting: event });
          break;
        case 'battle': {
          const { type: _, ...battle } = event;
          const endsAt = performance.now() + battle.remainingMs;
          patchState(store, ({ told }) => ({
            waiting: battle,
            told: [...told, { ...battle, endsAt }],
          }));
          if (isOver(battle)) {
            // There is nothing else to hear, and the server knows that it was told
            close();
          }
          break;
        }
        case 'cancelled':
          lost(store.told().length ? 'friendBattle.cancelled' : 'friendBattle.notStarted');
          break;
        case 'error':
          if (event.code === 'NO_ROOM') {
            lost();
          } else if (event.code === 'ALREADY_OPEN') {
            // Another tab is in it
            leave();
          } else if (event.code !== 'TOO_LATE') {
            patchState(store, ({ refused }) => ({ refused: refused + 1 }));
          }
          break;
      }
    }

    function enter(room: string): void {
      if (store._live.room === room || store._done.has(room)) {
        return;
      }
      // Another battle has begun while the end of the last one was still on screen
      leave();
      patchState(store, { draft: null });
      store._live.room = room;
      store._live.connection = store._connections.enter(room, {
        event: told,
        connected: (connected) => patchState(store, { connected }),
        lost: () => lost(),
      });
    }

    async function answer(id: string, send: () => Promise<void>): Promise<boolean> {
      if (store.answering()) {
        return false;
      }
      patchState(store, { answering: true, error: null });
      let answered = true;
      try {
        await send();
      } catch (error) {
        answered = false;
        if (!(error instanceof HttpErrorResponse && error.status === 404)) {
          patchState(store, { error: { id, key: errorKey(error) } });
        }
      }
      await store._friends.load();
      patchState(store, { answering: false });
      return answered;
    }

    function write(friendId: number | null, challengeId: string | null): void {
      const draft = { friendId, challengeId, mode: null, teamId: null, from: null };
      patchState(store, { draft, error: null });
    }

    return {
      enter,
      /** The answers of friends, as the situation tells them */
      hear(answers: readonly ChallengeAnswer[]): boolean {
        const shown = new Set(store.answers().map(({ id }) => id));
        const fresh = answers.filter(({ id }) => !shown.has(id) && !store._done.has(id));
        patchState(store, ({ answers: before }) => ({ answers: [...before, ...fresh] }));
        return fresh.length > 0;
      },
      closeAnswer(id: string): void {
        store._done.add(id);
        patchState(store, ({ answers }) => ({ answers: answers.filter((one) => one.id !== id) }));
      },
      /** The notice goes; the challenge stays among the requests */
      closeNotice: (id: string) => patchState(store, ({ seen }) => ({ seen: [...seen, id] })),

      startChallenge: (friendId: number) => write(friendId, null),
      startAccepting: (challengeId: string) => write(null, challengeId),
      chooseMode(mode: FriendBattleMode): void {
        patchState(store, ({ draft }) => ({ draft: draft && { ...draft, mode } }));
      },
      chooseTeam(teamId: number): void {
        patchState(store, ({ draft }) => ({ draft: draft && { ...draft, teamId } }));
      },
      /** The dialog waits for the player to come back from the teams */
      editTeams(): void {
        const { url } = store._router;
        // From the teams there is nowhere to go back to but the start
        const from = url.startsWith(TEAMS_PATH) ? '/' : url;
        patchState(store, ({ draft }) => ({ draft: draft && { ...draft, from } }));
      },
      dropDraft: () => patchState(store, { draft: null, error: null }),
      /** The panel is open again */
      takeReturn: () => patchState(store, { returned: false }),

      /** The error, or null when it went well */
      async challenge(
        friendId: number,
        mode: FriendBattleMode,
        teamId: number | null,
      ): Promise<TranslationKey | null> {
        try {
          await firstValueFrom(store._service.challenge(friendId, mode, teamId));
          return null;
        } catch (error) {
          return errorKey(error);
        }
      },
      /** An even one needs a team. False when it could not be: `error` says why */
      accept: (id: string, teamId: number | null = null) =>
        answer(id, async () => {
          const { room } = await firstValueFrom(store._service.acceptChallenge(id, teamId));
          enter(room);
        }),
      reject: (id: string) => answer(id, () => firstValueFrom(store._service.rejectChallenge(id))),

      /** What to do in the turn that was told as `version` */
      act: (version: number, action: BattleAction) =>
        store._live.connection?.send({ type: 'act', version, action }),
      /** The other one wins; the server says so */
      forfeit: () => store._live.connection?.send({ type: 'forfeit' }),
      leave,
      _reset(): void {
        close();
        store._live.room = null;
        store._done.clear();
        patchState(store, initialState);
      },
    };
  }),
  withHooks({
    onInit(store) {
      if (!store._browser) {
        return;
      }
      // The battle belongs to the session
      let session = store._session.token();
      effect(() => {
        const token = store._session.token();
        if (token !== session) {
          session = token;
          untracked(() => store._reset());
        }
      });
      store._router.events
        .pipe(filter((event) => event instanceof NavigationEnd))
        .subscribe(({ urlAfterRedirects: url }) => {
          const draft = store.draft();
          if (!draft || draft.from === null) {
            return;
          }
          if (url === draft.from) {
            const returned = draft.friendId !== null;
            patchState(store, { draft: { ...draft, from: null }, returned });
          } else if (!url.startsWith(TEAMS_PATH)) {
            // They went somewhere else instead
            patchState(store, { draft: null });
          }
        });
    },
  }),
);
