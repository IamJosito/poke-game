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
import { firstValueFrom } from 'rxjs';
import {
  GymDifficulty,
  GymLeader,
  GymLeague,
  Gyms,
  GymTier,
  GymWin,
  League,
  LeagueEnd,
  LeagueRival,
  LeagueRun,
} from '../models/gym.model';
import { GymService } from '../services/gym.service';
import { SessionStorageService } from '../services/session-storage.service';

/** The last team chosen against a leader, of each account in this browser and, in hard, apart */
export const GYM_TEAM_KEY = 'pokegame.gymTeam';
/** What `seen` says when it was the league, after the medals */
export const LEAGUE_ID = 'league';

/** The league just lost: who was drawn then and which of them, from 0, won */
export type LeagueLoss = { rivals: LeagueRival[]; by: number };

/** What this browser remembers of each of the two leagues, apart from the other one */
type Memory = {
  /** The last leader seen, by id, or `LEAGUE_ID`: what the list goes back to */
  seen: string | null;
  /** The rivals of the league have just been drawn and nobody has seen them come out yet */
  drawn: boolean;
  /** Told until another draw is asked for */
  loss: LeagueLoss | null;
};

type GymState = {
  /** The leaders and the medals as last told; null until they are */
  gyms: Gyms | null;
  failed: boolean;
  /** The last medal of normal has just been won and nobody has told what it opens yet */
  allMedals: boolean;
  memory: Record<GymDifficulty, Memory>;
};

const NOTHING: Memory = { seen: null, drawn: false, loss: null };

const initialState: GymState = {
  gyms: null,
  failed: false,
  allMedals: false,
  memory: { normal: NOTHING, hard: NOTHING },
};

const NO_MEDALS: readonly number[] = [];
const NO_TIERS: readonly GymTier[] = [];

/** The league with a leader beaten and what that has won */
function withWin(gyms: GymLeague, id: string, win: GymWin): GymLeague {
  const { medals, tiers, league } = gyms;
  return {
    // It opens with the last medal
    league: { ...league, open: league.open || win.allMedals },
    medals: win.medal === null ? medals : [...medals, win.medal].sort((a, b) => a - b),
    tiers: tiers.map((tier) => ({
      ...tier,
      open: tier.open || tier.medal === win.opened,
      won: tier.won || tier.medal === win.medal,
      leaders: tier.leaders.map((leader) =>
        leader.id === id ? { ...leader, beaten: true } : leader,
      ),
    })),
  };
}

/** The hard mode once the last medal of normal opens it, with its first medal */
function opened(hard: Gyms['hard']): Gyms['hard'] {
  const [first, ...rest] = hard.tiers;
  return { ...hard, open: true, tiers: [{ ...first, open: true }, ...rest] };
}

const codeOf = (failure: unknown): string =>
  (failure instanceof HttpErrorResponse && (failure.error as { code?: string } | null)?.code) || '';

/**
 * The gym leaders and the medals of the account, in the two leagues: each question and each change is
 * about one of them, the normal one when nothing is said. What was known stays while it is asked for again, so
 * the medals of the menu, the card and the tournament never go back to none
 */
export const GymStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(GymService),
    _session: inject(SessionStorageService),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
    _request: { last: 0 },
  })),
  withComputed(({ gyms }) => ({
    /** The numbers of the medals won in normal, from 1: those that open the rest of the game */
    medals: computed(() => gyms()?.normal.medals ?? NO_MEDALS),
    hardMedals: computed(() => gyms()?.hard.medals ?? NO_MEDALS),
    /** The hard mode can be played: with the 8 medals of normal */
    hardOpen: computed(() => !!gyms()?.hard.open),
    /** The weekly challenge, null without its upgrade */
    weekly: computed(() => gyms()?.weekly ?? null),
  })),
  withMethods((store) => {
    /** What the server has just said of the league, over an answer that left before */
    function setLeague(
      difficulty: GymDifficulty,
      change: (league: League) => Partial<League>,
    ): void {
      store._request.last++;
      const gyms = store.gyms();
      if (gyms) {
        const side = gyms[difficulty];
        const league = { ...side.league, ...change(side.league) };
        patchState(store, { gyms: { ...gyms, [difficulty]: { ...side, league } } });
      }
    }

    function remember(difficulty: GymDifficulty, change: Partial<Memory>): void {
      const memory = store.memory();
      patchState(store, {
        memory: { ...memory, [difficulty]: { ...memory[difficulty], ...change } },
      });
    }

    const teamKey = (difficulty: GymDifficulty) =>
      `${GYM_TEAM_KEY}.${difficulty === 'hard' ? 'hard.' : ''}${store._session.user()?.id ?? 0}`;

    /** From the first medal to the last */
    const tiers = (difficulty: GymDifficulty = 'normal') =>
      store.gyms()?.[difficulty].tiers ?? NO_TIERS;
    /** The Elite Four and the Champion; null until they are told */
    const league = (difficulty: GymDifficulty = 'normal') =>
      store.gyms()?.[difficulty].league ?? null;

    return {
      tiers,
      league,
      seen: (difficulty: GymDifficulty = 'normal') => store.memory()[difficulty].seen,
      drawn: (difficulty: GymDifficulty = 'normal') => store.memory()[difficulty].drawn,
      loss: (difficulty: GymDifficulty = 'normal') => store.memory()[difficulty].loss,
      /** Asks for the leaders again; without an account there are none */
      async load(): Promise<void> {
        const token = store._session.token();
        if (!store._browser || !token) {
          return;
        }
        const request = ++store._request.last;
        const current = () => store._session.token() === token && request === store._request.last;
        patchState(store, { failed: false });
        try {
          const gyms = await firstValueFrom(store._service.gyms());
          if (current()) {
            patchState(store, { gyms });
          }
        } catch {
          if (current()) {
            patchState(store, { failed: true });
          }
        }
      },
      find(
        id: string,
        difficulty: GymDifficulty = 'normal',
      ): { tier: GymTier; leader: GymLeader } | null {
        for (const tier of tiers(difficulty)) {
          const leader = tier.leaders.find((one) => one.id === id);
          if (leader) {
            return { tier, leader };
          }
        }
        return null;
      },
      /** What beating a leader has changed, at once: the server is asked again by who shows it */
      won(id: string, win: GymWin): void {
        const { difficulty } = win;
        const gyms = store.gyms();
        // An answer that left before the win would take it back
        store._request.last++;
        const completed = win.allMedals && difficulty === 'normal';
        patchState(store, { allMedals: store.allMedals() || completed });
        if (win.medal !== null) {
          // With a new medal the list goes on to the one it opens
          remember(difficulty, { seen: null });
        }
        if (gyms) {
          const hard = completed ? opened(gyms.hard) : gyms.hard;
          patchState(store, {
            gyms: {
              ...gyms,
              hard,
              [difficulty]: { ...gyms[difficulty], ...withWin(gyms[difficulty], id, win) },
            },
          });
        }
      },
      /** The weekly challenge has just been won */
      weeklyWon(): void {
        const gyms = store.gyms();
        store._request.last++;
        if (gyms?.weekly) {
          patchState(store, { gyms: { ...gyms, weekly: { ...gyms.weekly, won: true } } });
        }
      },
      /**
       * Enters the league with those copies. The answer is null once it is done, or the code of why it
       * could not be: «» when the server could not be asked
       */
      async enterLeague(
        team: readonly number[],
        difficulty: GymDifficulty = 'normal',
      ): Promise<string | null> {
        let run: LeagueRun;
        try {
          run = await firstValueFrom(store._service.enterLeague(team, difficulty));
        } catch (failure) {
          return codeOf(failure);
        }
        setLeague(difficulty, () => ({ run }));
        remember(difficulty, { drawn: true, loss: null });
        return null;
      },
      /** Leaves the league; false when the server could not be told */
      async leaveLeague(difficulty: GymDifficulty = 'normal'): Promise<boolean> {
        try {
          await firstValueFrom(store._service.leaveLeague(difficulty));
        } catch (failure) {
          if (codeOf(failure) !== 'NO_RUN') {
            return false;
          }
        }
        setLeague(difficulty, () => ({ run: null }));
        remember(difficulty, { drawn: false, loss: null });
        return true;
      },
      /**
       * A battle of the league is halfway from now on, until it ends. The defeat before it and the draw
       * are old news, even if the player came back to the battle without going through them
       */
      leagueFighting(difficulty: GymDifficulty = 'normal'): void {
        remember(difficulty, { drawn: false, loss: null });
        setLeague(difficulty, ({ run }) => ({
          run: run && { ...run, battle: true, blocked: null },
        }));
      },
      /** What the end of a battle of the league has changed, at once */
      leagueEnded({ won, number, champion, nextRivals, difficulty }: LeagueEnd): void {
        const before = league(difficulty)?.run;
        if (!won && before) {
          remember(difficulty, { loss: { rivals: before.rivals, by: number - 1 } });
        }
        setLeague(difficulty, ({ run, beaten }) =>
          champion
            ? { run: null, beaten: beaten + 1 }
            : {
                run: run && {
                  ...run,
                  battle: false,
                  wins: won ? number : 0,
                  rivals: nextRivals ?? run.rivals,
                },
              },
        );
      },
      /** The defeat has been told: what comes is the draw after it */
      drawAgain(difficulty: GymDifficulty = 'normal'): void {
        remember(difficulty, { drawn: true, loss: null });
      },
      drawSeen(difficulty: GymDifficulty = 'normal'): void {
        remember(difficulty, { drawn: false });
      },
      see(id: string, difficulty: GymDifficulty = 'normal'): void {
        remember(difficulty, { seen: id });
      },
      /** What the eight medals open has been told */
      medalsTold(): void {
        patchState(store, { allMedals: false });
      },
      /** The copies chosen the last time in that league, in their order; none before the first one */
      team(difficulty: GymDifficulty = 'normal'): number[] {
        const stored = store._browser ? localStorage.getItem(teamKey(difficulty)) : null;
        try {
          const ids: unknown = JSON.parse(stored ?? '[]');
          return Array.isArray(ids) ? ids.filter((id) => typeof id === 'number') : [];
        } catch {
          return [];
        }
      },
      keepTeam(copyIds: readonly number[], difficulty: GymDifficulty = 'normal'): void {
        if (store._browser) {
          localStorage.setItem(teamKey(difficulty), JSON.stringify(copyIds));
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      // Each account has its own medals
      let known = store._session.token();
      effect(() => {
        const token = store._session.token();
        if (token !== known) {
          known = token;
          untracked(() => patchState(store, initialState));
        }
      });
    },
  }),
);
