import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';
import { patchState, signalStore, withMethods, withProps, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ItemKind } from '../models/inventory.model';
import { TrainingPriceId, TrainingPrices } from '../models/training.model';
import { PriceService } from '../services/price.service';
import { SessionStorageService } from '../services/session-storage.service';
import { priceOf } from '../Shop/shop-catalog';

type PriceState = {
  /** The purchase prices an admin changed, by `kind:id` */
  changed: ReadonlyMap<string, number>;
  /** Grows each time the server may have other prices, for those who get them elsewhere */
  version: number;
  /** What the account of `token` pays of each price, in percent */
  percents: { token: string | null; shop: number; training: number };
};

/** What the training zone charges while an admin has not changed it */
export const TRAINING_BASE_PRICES: TrainingPrices = {
  point: 5,
  move: 250,
  nature: 500,
  ability: 500,
};

const initialState: PriceState = {
  changed: new Map(),
  version: 0,
  percents: { token: null, shop: 100, training: 100 },
};

/**
 * `percent` of a price, rounded once to the nearest pokédollar, halves up, as the server does in
 * `prices/Discounts.kt`
 */
export function percentOf(price: number, percent: number): number {
  return Math.floor((price * percent + 50) / 100);
}

/**
 * The purchase prices: those an admin changed, over those of the catalog, and then the discount of
 * the account. Nothing is asked for until `load` is called
 */
export const PriceStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(PriceService),
    _session: inject(SessionStorageService),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
    /** Only the answer to the last request is kept */
    _requests: { last: 0 },
  })),
  withMethods((store) => {
    async function load(): Promise<void> {
      if (!store._browser) {
        return;
      }
      const request = ++store._requests.last;
      const token = store._session.token();
      try {
        const answer = await firstValueFrom(store._service.changed());
        if (request === store._requests.last) {
          const { prices, shopPercent = 100, trainingPercent = 100 } = answer;
          patchState(store, {
            changed: new Map(prices.map(({ kind, id, price }) => [`${kind}:${id}`, price])),
            percents: { token, shop: shopPercent, training: trainingPercent },
          });
        }
      } catch {
        // What there was is kept: the server refuses a purchase with an old price
      }
    }

    /** The discounts are those of the account that asked: another session has its own */
    function percent(of: 'shop' | 'training'): number {
      const percents = store.percents();
      return percents.token === store._session.token() ? percents[of] : 100;
    }

    return {
      load,
      /** The prices changed, or may have while not listening */
      refresh(): void {
        patchState(store, ({ version }) => ({ version: version + 1 }));
        void load();
      },
      /** Price of one unit, or `null` for what is not on sale */
      priceOf(kind: ItemKind, id: string): number | null {
        const price = store.changed().get(`${kind}:${id}`) ?? priceOf(kind, id);
        return price === null ? null : percentOf(price, percent('shop'));
      },
      /** What one stat point, new move, nature or ability costs in the training zone */
      trainingPrice(id: TrainingPriceId): number {
        const price = store.changed().get(`training:${id}`) ?? TRAINING_BASE_PRICES[id];
        return percentOf(price, percent('training'));
      },
    };
  }),
);
