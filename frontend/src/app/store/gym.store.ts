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
  GymLeader,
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

/** The last team chosen against a leader, of each account in this browser */
export const GYM_TEAM_KEY = 'pokegame.gymTeam';
/** What `seen` says when it was the league, after the medals */
export const LEAGUE_ID = 'league';

/** The league just lost: who was drawn then and which of them, from 0, won */
export type LeagueLoss = { rivals: LeagueRival[]; by: number };

type GymState = {
  /** The leaders and the medals as last told; null until they are */
  gyms: Gyms | null;
  failed: boolean;
  /** The last medal has just been won and nobody has told what it opens yet */
  allMedals: boolean;
  /** The last leader seen, by id, or `LEAGUE_ID`: what the list goes back to */
  seen: string | null;
  /** The rivals of the league have just been drawn and nobody has seen them come out yet */
  drawn: boolean;
  /** Told until another draw is asked for */
  loss: LeagueLoss | null;
};

const initialState: GymState = {
  gyms: null,
  failed: false,
  allMedals: false,
  seen: null,
  drawn: false,
  loss: null,
};

const NO_MEDALS: readonly number[] = [];

const codeOf = (failure: unknown): string =>
  (failure instanceof HttpErrorResponse && (failure.error as { code?: string } | null)?.code) || '';

/**
 * The gym leaders and the medals of the account. What was known stays while it is asked for again, so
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
    /** The numbers of the medals won, from 1 */
    medals: computed(() => gyms()?.normal.medals ?? NO_MEDALS),
    /** From the first medal to the last */
    tiers: computed(() => gyms()?.normal.tiers ?? []),
    /** The Elite Four and the Champion; null until they are told */
    league: computed(() => gyms()?.normal.league ?? null),
  })),
  withMethods((store) => {
    /** What the server has just said of the league, over an answer that left before */
    function setLeague(change: (league: League) => Partial<League>): void {
      store._request.last++;
      const gyms = store.gyms();
      if (gyms) {
        const { league } = gyms.normal;
        patchState(store, {
          gyms: {
            ...gyms,
            normal: { ...gyms.normal, league: { ...league, ...change(league) } },
          },
        });
      }
    }

    const teamKey = () => `${GYM_TEAM_KEY}.${store._session.user()?.id ?? 0}`;

    return {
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
      find(id: string): { tier: GymTier; leader: GymLeader } | null {
        for (const tier of store.tiers()) {
          const leader = tier.leaders.find((one) => one.id === id);
          if (leader) {
            return { tier, leader };
          }
        }
        return null;
      },
      /** What beating a leader has changed, at once: the server is asked again by who shows it */
      won(id: string, win: GymWin): void {
        const gyms = store.gyms();
        // An answer that left before the win would take it back
        store._request.last++;
        patchState(store, {
          allMedals: store.allMedals() || win.allMedals,
          // With a new medal the list goes on to the one it opens
          ...(win.medal === null ? {} : { seen: null }),
        });
        if (!gyms) {
          return;
        }
        const { medals, tiers, league } = gyms.normal;
        patchState(store, {
          gyms: {
            ...gyms,
            normal: {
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
            },
          },
        });
      },
      /**
       * Enters the league with those copies. The answer is null once it is done, or the code of why it
       * could not be: «» when the server could not be asked
       */
      async enterLeague(team: readonly number[]): Promise<string | null> {
        let run: LeagueRun;
        try {
          run = await firstValueFrom(store._service.enterLeague(team));
        } catch (failure) {
          return codeOf(failure);
        }
        setLeague(() => ({ run }));
        patchState(store, { drawn: true, loss: null });
        return null;
      },
      /** Leaves the league; false when the server could not be told */
      async leaveLeague(): Promise<boolean> {
        try {
          await firstValueFrom(store._service.leaveLeague());
        } catch (failure) {
          if (codeOf(failure) !== 'NO_RUN') {
            return false;
          }
        }
        setLeague(() => ({ run: null }));
        patchState(store, { drawn: false, loss: null });
        return true;
      },
      /**
       * A battle of the league is halfway from now on, until it ends. The defeat before it and the draw
       * are old news, even if the player came back to the battle without going through them
       */
      leagueFighting(): void {
        patchState(store, { drawn: false, loss: null });
        setLeague(({ run }) => ({ run: run && { ...run, battle: true, blocked: null } }));
      },
      /** What the end of a battle of the league has changed, at once */
      leagueEnded({ won, number, champion, nextRivals }: LeagueEnd): void {
        const before = store.league()?.run;
        if (!won && before) {
          patchState(store, { loss: { rivals: before.rivals, by: number - 1 } });
        }
        setLeague(({ run, beaten }) =>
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
      drawAgain(): void {
        patchState(store, { drawn: true, loss: null });
      },
      drawSeen(): void {
        patchState(store, { drawn: false });
      },
      see(id: string): void {
        patchState(store, { seen: id });
      },
      /** What the eight medals open has been told */
      medalsTold(): void {
        patchState(store, { allMedals: false });
      },
      /** The copies chosen the last time, in their order; none before the first one */
      team(): number[] {
        const stored = store._browser ? localStorage.getItem(teamKey()) : null;
        try {
          const ids: unknown = JSON.parse(stored ?? '[]');
          return Array.isArray(ids) ? ids.filter((id) => typeof id === 'number') : [];
        } catch {
          return [];
        }
      },
      keepTeam(copyIds: readonly number[]): void {
        if (store._browser) {
          localStorage.setItem(teamKey(), JSON.stringify(copyIds));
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
