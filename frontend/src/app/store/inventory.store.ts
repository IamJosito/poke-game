import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, effect, inject, PLATFORM_ID, untracked } from '@angular/core';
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
import { AdminResource } from '../models/admin.model';
import { CartLine, CosmeticKind, cosmeticKey, Inventory, Item } from '../models/inventory.model';
import { InventoryService } from '../services/inventory.service';
import { RequestQueue } from '../services/request-queue';
import { SessionStorageService } from '../services/session-storage.service';
import { Berry, berryOf } from '../shared/Wallet/berries';
import { WalletStore } from './wallet.store';

type InventoryState = {
  /** What the server says the trainer owns; `null` until it answers */
  inventory: Inventory | null;
  /** What the starting batch gave and has not been told about yet */
  starterBatch: AdminResource[];
  /** The inventory is only asked for once something needs it */
  requested: boolean;
  /** When each berry working ends by the clock of this device, by its name */
  berryEnds: Readonly<Record<string, number>>;
  /** The time the countdowns of the berries go by, ticking while one is working */
  now: number;
};

const initialState: InventoryState = {
  inventory: null,
  starterBatch: [],
  requested: false,
  berryEnds: {},
  now: 0,
};

/** `none`: there was no unit of that berry left */
export type UseBerryOutcome = 'used' | 'none' | 'failed';

/** `notEnough`: there were fewer units than asked for */
export type DiscardOutcome = 'discarded' | 'notEnough' | 'failed';

/** `spent`: there was no rescue ball left for today, so it is time for the arcade */
export type RescueOutcome = { status: 'granted' | 'spent' | 'failed'; rescuesLeft: number };

export type CheckoutOutcome =
  | { status: 'bought'; charged: number; gifts: Item[] }
  | {
      status:
        'notEnoughMoney' | 'alreadyOwned' | 'itemLimit' | 'priceChanged' | 'invalid' | 'failed';
    };

type Rejected = Exclude<CheckoutOutcome['status'], 'bought'>;

const CHECKOUT_ERRORS: Record<number, Rejected> = {
  400: 'invalid',
  402: 'notEnoughMoney',
  409: 'alreadyOwned',
};

/** The code of a refusal that shares its status with others, or `null` */
function conflictCode(error: unknown): string | null {
  return error instanceof HttpErrorResponse && error.status === 409
    ? ((error.error as { code?: string } | null)?.code ?? null)
    : null;
}

/** What the starter gave in this answer; an older answer only says the Poké Balls */
function starterOf({ starterBatch, starterPack }: Inventory): AdminResource[] {
  if (starterBatch?.length) {
    return starterBatch;
  }
  return starterPack ? [{ itemId: 'poke-ball', quantity: starterPack }] : [];
}

/**
 * The Poké Balls and items of the account; a visitor has none, so theirs is never loaded. The server
 * decides what is spent, given and bought; this keeps what it answered.
 */
export const InventoryStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(InventoryService),
    _session: inject(SessionStorageService),
    _wallet: inject(WalletStore),
    _queue: inject(RequestQueue),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
  })),
  withComputed(({ inventory, berryEnds, now }) => ({
    loaded: computed(() => inventory() !== null),
    /** Units of each ball, by its PokeAPI name */
    balls: computed(
      (): ReadonlyMap<string, number> =>
        new Map((inventory()?.pokeballs ?? []).map(({ id, quantity }) => [id, quantity])),
    ),
    ballCount: computed(() =>
      (inventory()?.pokeballs ?? []).reduce((total, { quantity }) => total + quantity, 0),
    ),
    cosmetics: computed((): ReadonlySet<string> => new Set(inventory()?.cosmetics ?? [])),
    /** Units of each berry, by its PokeAPI name */
    berries: computed(
      (): ReadonlyMap<string, number> =>
        new Map((inventory()?.berries ?? []).map(({ id, quantity }) => [id, quantity])),
    ),
    /** The berries working and the seconds each has left, the one with most of them first */
    activeBerries: computed((): readonly { berry: Berry; secondsLeft: number }[] =>
      Object.entries(berryEnds())
        .flatMap(([id, endsAt]) => {
          const berry = berryOf(id);
          const secondsLeft = Math.ceil((endsAt - now()) / 1000);
          return berry && secondsLeft > 0 ? [{ berry, secondsLeft }] : [];
        })
        .sort((one, other) => other.secondsLeft - one.secondsLeft),
    ),
    /** Several berries can work at once, with the «lasting berries» upgrade */
    lastingBerries: computed(() => !!inventory()?.activeBerries),
  })),
  withComputed(({ activeBerries }) => ({
    /** The berry with most time left, or `null` once none works */
    activeBerry: computed(() => activeBerries()[0] ?? null),
    /** The berries whose effects apply right now */
    workingBerries: computed(() => activeBerries().map(({ berry }) => berry)),
  })),
  withMethods((store) => {
    /** Keeps an answer, unless the session changed while it was on its way */
    function keep(inventory: Inventory, session: string): boolean {
      if (store._session.token() !== session) {
        return false;
      }
      const given = starterOf(inventory);
      const working =
        inventory.activeBerries ?? (inventory.activeBerry ? [inventory.activeBerry] : []);
      const now = Date.now();
      patchState(store, ({ starterBatch }) => ({
        inventory,
        starterBatch: [...starterBatch, ...given],
        berryEnds: Object.fromEntries(
          working.map(({ id, secondsLeft }) => [id, now + secondsLeft * 1000]),
        ),
        now,
      }));
      return true;
    }

    /** Takes a unit of a ball off at once, before the server answers; false when there was none */
    function takeOff(ball: string): boolean {
      const inventory = store.inventory();
      if (!store._browser || !inventory || (store.balls().get(ball) ?? 0) <= 0) {
        return false;
      }
      patchState(store, {
        inventory: {
          ...inventory,
          pokeballs: inventory.pokeballs
            .map((item) => (item.id === ball ? { ...item, quantity: item.quantity - 1 } : item))
            .filter(({ quantity }) => quantity > 0),
        },
      });
      return true;
    }

    async function load(): Promise<void> {
      const session = store._session.token();
      if (!store._browser || !session || !store.requested()) {
        return;
      }
      try {
        await store._queue.run(async () => {
          keep(await firstValueFrom(store._service.inventory()), session);
        });
      } catch {
        // Kept as it was: the next request tries again
      }
    }

    return {
      load,
      /** A ball the server has already spent, as in a battle: only its count is left to follow */
      ballSpent: (ball: string): void => void takeOff(ball),
      /** Something needs the inventory: it is asked for now and with each new session */
      show(): void {
        patchState(store, { requested: true });
      },
      /** The starter pack has been told about */
      dismissStarterPack(): void {
        patchState(store, { starterBatch: [] });
      },
      owns(kind: CosmeticKind, id: string): boolean {
        return store.cosmetics().has(cosmeticKey(kind, id));
      },
      /**
       * Spends a [ball] on a throw. It is taken off at once, so the count follows the throw, and the
       * answer of the server replaces it. Returns false when there was none.
       */
      async throwBall(ball: string): Promise<boolean> {
        const session = store._session.token();
        if (!session || !takeOff(ball)) {
          return false;
        }
        try {
          await store._queue.run(async () => {
            keep(await firstValueFrom(store._service.throwBall(ball)), session);
          });
        } catch {
          // The server knows best: its count comes back
          void load();
        }
        return true;
      },
      /**
       * Spends one [berry] and makes it the one working, in place of the one before. The server
       * checks there is one and says until when it works
       */
      async useBerry(berry: string): Promise<UseBerryOutcome> {
        const session = store._session.token();
        if (!store._browser || !session || (store.berries().get(berry) ?? 0) <= 0) {
          return 'none';
        }
        try {
          await store._queue.run(async () => {
            keep(await firstValueFrom(store._service.useBerry(berry)), session);
          });
          return 'used';
        } catch (error) {
          // The server knows best: its count comes back
          void load();
          return error instanceof HttpErrorResponse && error.status === 409 ? 'none' : 'failed';
        }
      },
      /** Throws away [quantity] units of a ball or an item; the server checks there are enough */
      async discard(itemId: string, quantity: number): Promise<DiscardOutcome> {
        const session = store._session.token();
        if (!store._browser || !session) {
          return 'failed';
        }
        try {
          await store._queue.run(async () => {
            keep(await firstValueFrom(store._service.discard(itemId, quantity)), session);
          });
          return 'discarded';
        } catch (error) {
          // The server knows best: its count comes back
          void load();
          return error instanceof HttpErrorResponse && error.status === 409
            ? 'notEnough'
            : 'failed';
        }
      },
      /** Asks for a basic ball when none is left */
      async rescue(): Promise<RescueOutcome> {
        const failed: RescueOutcome = { status: 'failed', rescuesLeft: 0 };
        const session = store._session.token();
        if (!store._browser || !session) {
          return failed;
        }
        try {
          const rescue = await store._queue.run(async () => {
            const answer = await firstValueFrom(store._service.rescue());
            keep(answer.inventory, session);
            return answer;
          });
          return {
            status: rescue.granted ? 'granted' : 'spent',
            rescuesLeft: rescue.rescuesLeft,
          };
        } catch {
          // Perhaps there were balls after all
          void load();
          return failed;
        }
      },
      /** Buys the whole cart at once, or nothing */
      async checkout(items: CartLine[], total: number): Promise<CheckoutOutcome> {
        const session = store._session.token();
        if (!store._browser || !session || !items.length) {
          return { status: 'invalid' };
        }
        try {
          return await store._queue.run(async () => {
            const bought = await firstValueFrom(store._service.checkout(items, total));
            if (keep(bought.inventory, session)) {
              store._wallet.receive({ wallet: bought.wallet });
            }
            return { status: 'bought', charged: bought.charged, gifts: bought.gifts };
          });
        } catch (error) {
          const code = conflictCode(error);
          if (code === 'PRICE_CHANGED') {
            return { status: 'priceChanged' };
          }
          if (code === 'ITEM_LIMIT') {
            // Something filled up meanwhile: nothing was charged, and the real counts come back
            await load();
            return { status: 'itemLimit' };
          }
          const status = error instanceof HttpErrorResponse ? CHECKOUT_ERRORS[error.status] : null;
          return { status: status ?? 'failed' };
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      // Each session has its own inventory, asked for once something needs it
      effect(() => {
        store._session.token();
        store.requested();
        untracked(() => {
          patchState(store, { inventory: null, berryEnds: {} });
          void store.load();
        });
      });

      // The countdown of the berry ticks each second until it is over, only in the browser
      let ticking: ReturnType<typeof setInterval> | undefined;
      effect(() => {
        const ends = Object.values(store.berryEnds());
        untracked(() => {
          clearInterval(ticking);
          if (!store._browser || !ends.length) {
            return;
          }
          const endsAt = Math.max(...ends);
          ticking = setInterval(() => {
            const now = Date.now();
            patchState(store, now >= endsAt ? { now, berryEnds: {} } : { now });
          }, 1000);
        });
      });
      inject(DestroyRef).onDestroy(() => clearInterval(ticking));
    },
  }),
);
