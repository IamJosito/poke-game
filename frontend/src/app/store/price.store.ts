import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';
import { patchState, signalStore, withMethods, withProps, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ItemKind } from '../models/inventory.model';
import { TrainingPriceId, TrainingPrices } from '../models/training.model';
import { PriceService } from '../services/price.service';
import { priceOf } from '../Shop/shop-catalog';

type PriceState = {
  /** The purchase prices an admin changed, by `kind:id` */
  changed: ReadonlyMap<string, number>;
  /** Grows each time the server may have other prices, for those who get them elsewhere */
  version: number;
};

/** What the training zone charges while an admin has not changed it */
export const TRAINING_BASE_PRICES: TrainingPrices = {
  point: 5,
  move: 250,
  nature: 500,
  ability: 500,
};

const initialState: PriceState = { changed: new Map(), version: 0 };

/**
 * The purchase prices: those an admin changed, over those of the catalog. Nothing is asked for
 * until `load` is called
 */
export const PriceStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(PriceService),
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
      try {
        const { prices } = await firstValueFrom(store._service.changed());
        if (request === store._requests.last) {
          patchState(store, {
            changed: new Map(prices.map(({ kind, id, price }) => [`${kind}:${id}`, price])),
          });
        }
      } catch {
        // What there was is kept: the server refuses a purchase with an old price
      }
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
        return store.changed().get(`${kind}:${id}`) ?? priceOf(kind, id);
      },
      /** What one stat point, new move, nature or ability costs in the training zone */
      trainingPrice(id: TrainingPriceId): number {
        return store.changed().get(`training:${id}`) ?? TRAINING_BASE_PRICES[id];
      },
    };
  }),
);
