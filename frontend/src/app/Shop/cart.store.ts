import { computed, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import { CartLine, ItemKind, stacks } from '../models/inventory.model';
import { PriceStore } from '../store/price.store';
import { giftsFor, MAX_QUANTITY } from './shop-catalog';

type CartState = { lines: CartLine[] };

/** What can be put in the cart: a card style or a character only once */
function limit(kind: ItemKind, quantity: number): number {
  const max = stacks(kind) ? MAX_QUANTITY : 1;
  return Math.min(max, Math.max(0, Math.floor(quantity) || 0));
}

const same = (kind: ItemKind, id: string) => (line: CartLine) =>
  line.kind === kind && line.id === id;

/**
 * The cart of the shop, kept while moving around the app. The server works out the real total when
 * buying, and buys nothing if it is not the one shown here.
 */
export const CartStore = signalStore(
  { providedIn: 'root' },
  withState<CartState>({ lines: [] }),
  withProps(() => ({ _prices: inject(PriceStore) })),
  withComputed(({ lines, _prices }) => ({
    total: computed(() =>
      lines().reduce(
        (total, { kind, id, quantity }) => total + (_prices.priceOf(kind, id) ?? 0) * quantity,
        0,
      ),
    ),
    gifts: computed(() =>
      giftsFor(
        lines()
          .filter(({ kind }) => kind === 'ball')
          .reduce((total, { quantity }) => total + quantity, 0),
      ),
    ),
    count: computed(() => lines().reduce((total, { quantity }) => total + quantity, 0)),
  })),
  withMethods((store) => {
    /** Sets how many units of an item there are; none takes it out of the cart */
    function set(kind: ItemKind, id: string, quantity: number): void {
      const units = limit(kind, quantity);
      const lines = store.lines();
      const index = lines.findIndex(same(kind, id));
      if (units === 0) {
        patchState(store, { lines: lines.filter((line) => !same(kind, id)(line)) });
      } else if (index < 0) {
        patchState(store, { lines: [...lines, { kind, id, quantity: units }] });
      } else {
        patchState(store, {
          lines: lines.map((line, i) => (i === index ? { ...line, quantity: units } : line)),
        });
      }
    }

    function quantity(kind: ItemKind, id: string): number {
      return store.lines().find(same(kind, id))?.quantity ?? 0;
    }

    return {
      set,
      quantity,
      add(kind: ItemKind, id: string, units = 1): void {
        set(kind, id, quantity(kind, id) + units);
      },
      remove(kind: ItemKind, id: string): void {
        set(kind, id, 0);
      },
      clear(): void {
        patchState(store, { lines: [] });
      },
    };
  }),
);
