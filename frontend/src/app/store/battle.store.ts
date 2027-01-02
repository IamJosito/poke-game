import { LanguageService } from '../services/language.service';
import { ToastService } from '../shared/Toast/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { isPlatformBrowser } from '@angular/common';
import { computed, inject, PLATFORM_ID } from '@angular/core';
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
import { isHeldBerry } from '../catalog/held-items';
import {
  AbandonedBattle,
  Battle,
  BattleAction,
  BattleMode,
  BattleRare,
  EatenBerry,
  TurnResponse,
} from '../models/battle.model';
import { BattleService } from '../services/battle.service';
import { GymDifficulty } from '../models/gym.model';
import { SessionStorageService } from '../services/session-storage.service';
import { AuthStore } from './auth.store';
import { CaptureStore } from './capture.store';
import { GymStore } from './gym.store';
import { HeldItemStore } from './held-item.store';
import { InventoryStore } from './inventory.store';
import { ReputationStore } from './reputation.store';
import { TournamentStore } from './tournament.store';
import { WalletStore } from './wallet.store';

/**
 * `noTeam`: nobody to fight with; `zoneClosed` and `noZone`: the zone asked for is not open yet, or
 * there is none like that; `medalClosed`, `hardClosed`, `noLeader` and `badTeam`: the same of a gym leader, and the
 * Pokémon chosen cannot fight them; `noRun`: the player is not in the league or the tournament, or its team cannot go on; `noBall`: none of the ball to throw; `noChallenge`: there is no weekly
 * challenge to fight, not bought or already won; `gone`: this battle is over for the
 * server; `failed`: retry
 */
export type BattleError =
  | 'noTeam'
  | 'zoneClosed'
  /** The whistle could not call the species asked for */
  | 'noWhistle'
  | 'noZone'
  | 'medalClosed'
  | 'hardClosed'
  | 'noLeader'
  | 'badTeam'
  | 'noRun'
  | 'noBall'
  | 'noChallenge'
  | 'gone'
  | 'failed';

export const BATTLE_SPEED_KEY = 'pokegame.battleSpeed';
export const BATTLE_SPEEDS = [1, 1.5, 2] as const;
export type BattleSpeed = (typeof BATTLE_SPEEDS)[number];

export type ChooseRareOutcome =
  | { status: 'chosen'; itemId: string | null; money: number | null }
  /** What there is to choose from has changed, and is here already */
  | { status: 'changed' | 'failed' };

type BattleState = {
  /** The battle as the server last said it, which the screen reaches by playing the events */
  battle: Battle | null;
  error: BattleError | null;
  pending: boolean;
  /** How fast the battles are played, saved in this browser */
  speed: BattleSpeed;
  /** The rare items of the story at very hard, as last told; null until they are */
  rare: BattleRare | null;
  /** The pending one is being chosen */
  choosing: boolean;
  /**
   * The switch of «gentle hit» as the player has just left it, which counts over what a turn sent
   * before it says; null until it is touched
   */
  gentleChosen: boolean | null;
};

const initialState: BattleState = {
  battle: null,
  error: null,
  pending: false,
  speed: 1,
  rare: null,
  choosing: false,
  gentleChosen: null,
};

const CODES: Partial<Record<string, BattleError>> = {
  NO_TEAM: 'noTeam',
  ZONE_CLOSED: 'zoneClosed',
  NOT_OWNED: 'noWhistle',
  WHISTLE_USED: 'noWhistle',
  BAD_SPECIES: 'noWhistle',
  NO_ZONE: 'noZone',
  MEDAL_CLOSED: 'medalClosed',
  HARD_CLOSED: 'hardClosed',
  NO_LEADER: 'noLeader',
  BAD_TEAM: 'badTeam',
  LEVEL_TOO_LOW: 'badTeam',
  COPY_WORKING: 'badTeam',
  COPY_RESERVED: 'badTeam',
  ITEM_REPEATED: 'badTeam',
  NO_RUN: 'noRun',
  NO_TOURNAMENT: 'noRun',
  COPY_GONE: 'noRun',
  NO_BALL: 'noBall',
  CHALLENGE_LOCKED: 'noChallenge',
  CHALLENGE_WON: 'noChallenge',
};

function errorOf(failure: unknown): BattleError {
  if (!(failure instanceof HttpErrorResponse)) {
    return 'failed';
  }
  const code = (failure.error as { code?: string } | null)?.code;
  const known = code && CODES[code];
  if (known) {
    return known;
  }
  return failure.status === 404 || failure.status === 409 ? 'gone' : 'failed';
}

export const BattleStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(BattleService),
    _wallet: inject(WalletStore),
    _toasts: inject(ToastService),
    _language: inject(LanguageService),
    _reputation: inject(ReputationStore),
    _captures: inject(CaptureStore),
    _gyms: inject(GymStore),
    _tournaments: inject(TournamentStore),
    _heldItems: inject(HeldItemStore),
    _inventory: inject(InventoryStore),
    _auth: inject(AuthStore),
    _session: inject(SessionStorageService),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
  })),
  withComputed(({ battle, gentleChosen, _captures, _auth }) => ({
    /** Whether the switch of «gentle hit» is on; null where there is none */
    gentleHit: computed(() => {
      const told = battle()?.gentleHit;
      return told === undefined ? null : (gentleChosen() ?? told);
    }),
    /** Story battles won in a row, as of the last battle seen; null before any */
    streak: computed(() => (battle()?.mode === 'story' ? battle()!.streak : null)),
    /** Arcade battles won in a row in the series, as of the last battle seen */
    runWins: computed(() => (battle()?.mode === 'arcade' ? battle()!.runWins : 0)),
    /** The entries to a battle need a Pokémon in the team (the copies must be loaded) */
    hasTeam: computed(() => _captures.copies().some((copy) => copy.teamSlot !== null)),
    /** Battles need an account */
    loggedIn: computed(() => _auth.isLoggedIn()),
  })),
  withMethods((store) => {
    async function ask<T>(request: () => Promise<T>): Promise<T | null> {
      patchState(store, { pending: true, error: null });
      try {
        const answer = await request();
        patchState(store, { pending: false });
        return answer;
      } catch (failure) {
        patchState(store, { pending: false, error: errorOf(failure) });
        return null;
      }
    }

    async function loadRare(): Promise<void> {
      const session = store._session.token();
      if (!store._auth.isLoggedIn()) {
        patchState(store, { rare: null });
        return;
      }
      try {
        const rare = await firstValueFrom(store._service.rare());
        if (store._session.token() === session) {
          patchState(store, { rare });
        }
      } catch {
        // It is offered again the next time
      }
    }

    /** Who was drawn is told after a defeat, and a battle opened by its address does not have it yet */
    function leagueKnown(): void {
      if (!store._gyms.gyms()) {
        void store._gyms.load();
      }
    }

    /** The same of the bracket, which goes on from what it was */
    function tournamentKnown(): void {
      if (!store._tournaments.tournament()) {
        void store._tournaments.load();
      }
    }

    /** The bag and what each Pokémon holds are not as they were */
    function berriesChanged(): void {
      store._captures.reloadCopies();
      void store._heldItems.refresh();
    }

    return {
      /** Whether there is a rare item pending to choose */
      loadRare,
      /** Chooses the pending rare item, or takes its money with null when none is left */
      async chooseRare(itemId: string | null): Promise<ChooseRareOutcome> {
        const session = store._session.token();
        patchState(store, { choosing: true });
        try {
          const chosen = await firstValueFrom(store._service.chooseRare(itemId));
          if (store._session.token() === session) {
            patchState(store, { rare: chosen.rare });
            store._wallet.receive({ wallet: chosen.wallet });
            void store._heldItems.refresh();
          }
          return { status: 'chosen', itemId: chosen.itemId, money: chosen.money };
        } catch (failure) {
          if (failure instanceof HttpErrorResponse && [400, 409].includes(failure.status)) {
            await loadRare();
            return { status: 'changed' };
          }
          return { status: 'failed' };
        } finally {
          patchState(store, { choosing: false });
        }
      },
      /** A new battle, in that zone if there is one, which throws away the one before */
      async start(
        mode: BattleMode,
        zone: string | null = null,
        species?: number,
      ): Promise<Battle | null> {
        patchState(store, { battle: null, gentleChosen: null });
        const battle = await ask(() => firstValueFrom(store._service.start(mode, zone, species)));
        patchState(store, { battle });
        return battle;
      },
      /** The same against a gym leader, with the last team chosen */
      async startGym(leader: string, difficulty: GymDifficulty = 'normal'): Promise<Battle | null> {
        patchState(store, { battle: null });
        const battle = await ask(() =>
          firstValueFrom(store._service.startGym(leader, store._gyms.team(difficulty), difficulty)),
        );
        patchState(store, { battle });
        return battle;
      },
      /** The weekly challenge, with the last team chosen against a leader */
      async startWeekly(): Promise<Battle | null> {
        patchState(store, { battle: null });
        const battle = await ask(() =>
          firstValueFrom(store._service.startWeekly(store._gyms.team())),
        );
        patchState(store, { battle });
        return battle;
      },
      /** The next battle of the league, or the one of it that was left halfway */
      async startLeague(difficulty: GymDifficulty = 'normal'): Promise<Battle | null> {
        patchState(store, { battle: null });
        const battle = await ask(() => firstValueFrom(store._service.startLeague(difficulty)));
        patchState(store, { battle, ...(store.error() === 'badTeam' ? { error: 'noRun' } : {}) });
        if (battle) {
          // Before asking for it: what is noted here goes over an answer that was on its way
          store._gyms.leagueFighting(difficulty);
          leagueKnown();
        }
        return battle;
      },
      /** The battle of the round of the tournament, or that one if it was left halfway */
      async startTournament(): Promise<Battle | null> {
        patchState(store, { battle: null });
        const battle = await ask(() => firstValueFrom(store._service.startTournament()));
        patchState(store, { battle });
        if (battle) {
          // Before asking for it: what is noted here goes over an answer that was on its way
          store._tournaments.fighting();
          tournamentKnown();
        }
        return battle;
      },
      /** The unfinished battle the server keeps; null when there is none to go on with */
      async resume(mode: BattleMode, difficulty: GymDifficulty = 'normal'): Promise<Battle | null> {
        patchState(store, { battle: null });
        const battle = await ask(() => firstValueFrom(store._service.current(mode, difficulty)));
        patchState(store, { battle });
        if (battle && mode === 'league') {
          leagueKnown();
        } else if (battle && mode === 'tournament') {
          tournamentKnown();
        }
        return battle;
      },
      /**
       * Gives up the battle, which gives nothing: how the berries eaten in it were left, or null when
       * the server could not be told
       */
      async abandon(): Promise<EatenBerry[] | null> {
        const battle = store.battle();
        if (!battle) {
          return [];
        }
        let left: AbandonedBattle;
        try {
          left = await firstValueFrom(store._service.abandon(battle.id));
        } catch {
          return null;
        }
        const { berries, league, tournament, streakProtected } = left;
        if (streakProtected) {
          store._toasts.success(store._language.translate('battle.streakProtected'));
        }
        if (league) {
          store._gyms.leagueEnded(league);
        }
        if (tournament) {
          store._tournaments.ended(tournament);
        }
        patchState(store, { battle: null, error: null });
        if (berries.length) {
          berriesChanged();
        }
        return berries;
      },
      setSpeed(speed: BattleSpeed): void {
        patchState(store, { speed });
        if (store._browser) {
          localStorage.setItem(BATTLE_SPEED_KEY, String(speed));
        }
      },
      /** Flips the switch of «gentle hit» at once; false when the server could not keep it */
      async setGentleHit(on: boolean): Promise<boolean> {
        const before = store.gentleChosen();
        patchState(store, { gentleChosen: on });
        try {
          await firstValueFrom(store._service.setGentleHit(on));
          return true;
        } catch {
          patchState(store, { gentleChosen: before });
          return false;
        }
      },
      /** Loads the copies, to know whether there is a team to battle with */
      loadTeam(): void {
        store._captures.loadCopies();
      },
      /** The battle goes on after a turn that could not be sent */
      clearError(): void {
        patchState(store, { error: null });
      },
      async turn(action: BattleAction): Promise<TurnResponse | null> {
        const battle = store.battle();
        if (!battle || store.pending()) {
          return null;
        }
        const answer = await ask(() =>
          firstValueFrom(store._service.turn(battle.id, battle.version, action)),
        );
        if (store.error() === 'noBall') {
          // The server knows best: its count comes back
          void store._inventory.load();
        }
        if (answer) {
          for (const event of answer.events) {
            if (event.type === 'ball' && !event.returned) {
              store._inventory.ballSpent(event.ball);
            }
          }
          patchState(store, {
            battle: answer.battle,
            ...(answer.rare ? { rare: answer.rare } : {}),
          });
          if (answer.gym && battle.mode === 'weekly') {
            // Neither a medal nor a win over that leader. The battle may be one of last week, so only
            // the server knows whether the challenge of this one is won
            void store._gyms.load();
          } else if (answer.gym) {
            store._gyms.won(battle.leader!, answer.gym);
          }
          if (answer.league) {
            store._gyms.leagueEnded(answer.league);
          }
          if (answer.tournament) {
            store._tournaments.ended(answer.tournament);
          }
          if (answer.league?.champion) {
            // The trainer card tells of it
            void store._auth.refresh();
          }
          const prize = (answer.gym ?? answer.league)?.reward?.item;
          if (
            (answer.rare?.won && answer.rare.won.money === undefined) ||
            (prize && prize.money === null) ||
            answer.tournament?.item?.id
          ) {
            void store._heldItems.refresh();
          }
          // Those of the tournament are lent, with what they hold: nothing of the player is spent
          const lent = answer.battle.mode === 'tournament';
          const eaten = answer.events.some(
            (event) =>
              !lent &&
              // Spent, or had back
              ((event.type === 'item' && event.side === 'PLAYER' && event.spent) ||
                event.type === 'itemMoved') &&
              isHeldBerry(event.item),
          );
          if (eaten || answer.berries?.length || answer.items?.length || answer.caught?.heldItem) {
            berriesChanged();
          }
        }
        return answer;
      },
      /**
       * Shows what the battle saved: called once the screen has celebrated it, so the header does
       * not give it away before
       */
      settle({ battle, wallet, reputation, caught }: TurnResponse): void {
        store._wallet.receive({ wallet, earned: caught?.earned });
        store._reputation.receive(reputation);
        if (battle.mode !== 'tournament') {
          store._captures.reloadCopies();
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      if (!store._browser) {
        return;
      }
      const stored = localStorage.getItem(BATTLE_SPEED_KEY);
      const speed = BATTLE_SPEEDS.find((option) => String(option) === stored);
      if (speed) {
        patchState(store, { speed });
      }
    },
  }),
);
