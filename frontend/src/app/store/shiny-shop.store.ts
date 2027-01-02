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
import { ShinyShop, WeeklyMission } from '../models/shiny-shop.model';
import { SessionStorageService } from '../services/session-storage.service';
import { ShinyShopService } from '../services/shiny-shop.service';
import { PriceStore } from './price.store';
import { InventoryStore } from './inventory.store';
import { WalletStore } from './wallet.store';

export type ShinyBuyResult =
  'bought' | 'alreadyOwned' | 'notAvailable' | 'notEnoughTokens' | 'failed';

/** The upgrades that change what something costs */
const PRICE_UPGRADES = ['regular-customer', 'personal-trainer'];

const REFUSALS: Record<string, ShinyBuyResult> = {
  ALREADY_OWNED: 'alreadyOwned',
  NOT_AVAILABLE: 'notAvailable',
  NOT_ENOUGH_TOKENS: 'notEnoughTokens',
};

type ShinyShopState = {
  shop: ShinyShop | null;
  failed: boolean;
  /** Those of this week, null until asked for */
  missions: WeeklyMission[] | null;
  missionsFailed: boolean;
};

const EMPTY: ShinyShopState = { shop: null, failed: false, missions: null, missionsFailed: false };

/**
 * The shiny token shop and the upgrades of the account; a visitor has none. To know whether an
 * upgrade is owned, call `load()` and then ask `has(id)`.
 */
export const ShinyShopStore = signalStore(
  { providedIn: 'root' },
  withState<ShinyShopState>(EMPTY),
  withProps(() => ({
    _service: inject(ShinyShopService),
    _session: inject(SessionStorageService),
    _wallet: inject(WalletStore),
    _prices: inject(PriceStore),
    _inventory: inject(InventoryStore),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
  })),
  withComputed(({ shop, _wallet }) => {
    const owned = computed((): ReadonlySet<string> => new Set(shop()?.owned));
    /** What the wallet says, which follows what is earned, or else what came with the shop */
    const tokens = computed(() => _wallet.balance()?.shinyTokens ?? shop()?.shinyTokens ?? 0);
    return {
      owned,
      tokens,
      /** The door of the shop: from the first token, and for good once something was bought */
      open: computed(() => owned().size > 0 || tokens() > 0),
    };
  }),
  withMethods((store) => {
    async function load(): Promise<void> {
      const token = store._session.token();
      if (!store._browser || !token) {
        return;
      }
      patchState(store, { failed: false });
      try {
        const shop = await firstValueFrom(store._service.shop());
        if (store._session.token() === token) {
          patchState(store, { shop });
        }
      } catch {
        if (store._session.token() === token) {
          patchState(store, { failed: true });
        }
      }
    }

    async function loadMissions(): Promise<void> {
      const token = store._session.token();
      if (!store._browser || !token) {
        return;
      }
      patchState(store, { missionsFailed: false });
      try {
        const { missions } = await firstValueFrom(store._service.tokens());
        if (store._session.token() === token) {
          patchState(store, { missions });
          // What the server has just paid is in the wallet by now
          await store._wallet.load();
        }
      } catch {
        if (store._session.token() === token) {
          patchState(store, { missionsFailed: true });
        }
      }
    }

    return {
      load,
      loadMissions,
      /** Asks again only if it was already asked for, after something changed the account */
      async reload(): Promise<void> {
        if (store.shop()) {
          await load();
        }
      },
      /** Whether the account has bought that upgrade, once `load()` has answered */
      has(id: string): boolean {
        return store.owned().has(id);
      },
      async buy(id: string): Promise<ShinyBuyResult> {
        const token = store._session.token();
        try {
          const { owned, wallet } = await firstValueFrom(store._service.buy(id));
          const shop = store.shop();
          if (store._session.token() === token && shop) {
            patchState(store, { shop: { ...shop, owned, shinyTokens: wallet.shinyTokens } });
            store._wallet.receive({ wallet });
            // The berries working are told in another way from now on
            if (id === 'lasting-berries') {
              void store._inventory.load();
            }
          }
          if (PRICE_UPGRADES.includes(id)) {
            void store._prices.load();
          }
          return 'bought';
        } catch (error) {
          const code = error instanceof HttpErrorResponse ? error.error?.code : undefined;
          // The shop of the server is not the one on screen
          await Promise.all([load(), store._wallet.load()]);
          return REFUSALS[code] ?? 'failed';
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      // Each session has its own upgrades
      effect(() => {
        store._session.token();
        untracked(() => patchState(store, EMPTY));
      });
    },
  }),
);
