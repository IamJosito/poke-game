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
import { GymLeader, Gyms, GymTier, GymWin } from '../models/gym.model';
import { GymService } from '../services/gym.service';
import { SessionStorageService } from '../services/session-storage.service';

/** The last team chosen against a leader, of each account in this browser */
export const GYM_TEAM_KEY = 'pokegame.gymTeam';

type GymState = {
  /** The leaders and the medals as last told; null until they are */
  gyms: Gyms | null;
  failed: boolean;
  /** The last medal has just been won and nobody has told what it opens yet */
  allMedals: boolean;
  /** The last leader seen, by id, whom the list goes back to */
  seen: string | null;
};

const initialState: GymState = { gyms: null, failed: false, allMedals: false, seen: null };

const NO_MEDALS: readonly number[] = [];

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
  })),
  withMethods((store) => {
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
