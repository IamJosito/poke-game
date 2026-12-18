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
import { PokemonCopy } from '../models/capture.model';
import { Wallet } from '../models/wallet.model';
import { addCopy } from '../services/guest-box';
import { GuestProgressService } from '../services/guest-progress.service';
import { InventoryService } from '../services/inventory.service';
import { LanguageService } from '../services/language.service';
import { RequestQueue } from '../services/request-queue';
import { SessionStorageService } from '../services/session-storage.service';
import { ToastService } from '../shared/Toast/toast.service';
import { Berry, berryOf } from '../shared/Wallet/berries';
import { WalletStore } from './wallet.store';

type InventoryState = {
  /** What the server says the trainer owns; `null` until it answers */
  inventory: Inventory | null;
  /** What the starting batch gave and has not been told about yet */
  starterBatch: AdminResource[];
  /** The inventory is only asked for once something needs it */
  requested: boolean;
  /** When the berry working ends by the clock of this device, `null` when none is */
  berryEndsAt: number | null;
  /** The time the countdown of the berry goes by, ticking while one is working */
  now: number;
};

const initialState: InventoryState = {
  inventory: null,
  starterBatch: [],
  requested: false,
  berryEndsAt: null,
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
 * Without a session a visitor's answer carries their new signed wallet, and the Pokémon the
 * starting batch has just given them
 */
type Guest = { wallet: Wallet; token: string; copies?: PokemonCopy[] };

/**
 * The Poké Balls and items of the trainer, of the account or of the visitor's signed wallet. The
 * server decides what is spent, given and bought; this keeps what it answered.
 */
export const InventoryStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(InventoryService),
    _session: inject(SessionStorageService),
    _guest: inject(GuestProgressService),
    _wallet: inject(WalletStore),
    _queue: inject(RequestQueue),
    _toasts: inject(ToastService),
    _language: inject(LanguageService),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
  })),
  withComputed(({ inventory, berryEndsAt, now }) => ({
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
    /** The berry working and the seconds it has left, or `null` once its time is up */
    activeBerry: computed((): { berry: Berry; secondsLeft: number } | null => {
      const id = inventory()?.activeBerry?.id;
      const endsAt = berryEndsAt();
      const berry = id ? berryOf(id) : null;
      const left = endsAt === null ? 0 : Math.ceil((endsAt - now()) / 1000);
      return berry && left > 0 ? { berry, secondsLeft: left } : null;
    }),
  })),
  withComputed(({ activeBerry }) => ({
    /** The berry whose effect applies right now */
    workingBerry: computed(() => activeBerry()?.berry ?? null),
  })),
  withMethods((store) => {
    const guestToken = () => store._guest.wallet()?.token ?? null;

    /** Keeps an answer, unless the session changed while it was on its way */
    function keep(inventory: Inventory, session: string | null, guest?: Guest): boolean {
      if (store._session.token() !== session) {
        return false;
      }
      const given = starterOf(inventory);
      if (guest && !session) {
        store._guest.setWallet({ ...guest.wallet, token: guest.token });
        keepGuestPokemon(guest.copies ?? []);
      }
      const berry = inventory.activeBerry;
      const now = Date.now();
      patchState(store, ({ starterBatch }) => ({
        inventory,
        starterBatch: [...starterBatch, ...given],
        berryEndsAt: berry ? now + berry.secondsLeft * 1000 : null,
        now,
      }));
      return true;
    }

    /** The Pokémon a visitor is given stay in the Box of their browser */
    function keepGuestPokemon(given: readonly PokemonCopy[]): void {
      if (!given.length) {
        return;
      }
      let copies = store._guest.copies();
      let full = false;
      for (const copy of given) {
        const more = addCopy(copies, copy);
        full ||= !more;
        copies = more ?? copies;
      }
      store._guest.setCopies(copies);
      if (full) {
        store._toasts.error(store._language.translate('capture.boxesFull'));
      }
    }

    async function load(): Promise<void> {
      if (!store._browser || !store.requested()) {
        return;
      }
      const session = store._session.token();
      try {
        await store._queue.run(async () => {
          if (session) {
            keep(await firstValueFrom(store._service.inventory()), session);
          } else {
            const guest = await firstValueFrom(store._service.guestInventory(guestToken()));
            keep(guest.inventory, session, guest);
          }
        });
      } catch {
        // Kept as it was: the next request tries again
      }
    }

    return {
      load,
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
        const inventory = store.inventory();
        const left = store.balls().get(ball) ?? 0;
        if (!store._browser || !inventory || left <= 0) {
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
        const session = store._session.token();
        try {
          await store._queue.run(async () => {
            if (session) {
              keep(await firstValueFrom(store._service.throwBall(ball)), session);
            } else {
              const guest = await firstValueFrom(store._service.guestThrow(ball, guestToken()));
              keep(guest.inventory, session, guest);
            }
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
        if (!store._browser || (store.berries().get(berry) ?? 0) <= 0) {
          return 'none';
        }
        const session = store._session.token();
        try {
          await store._queue.run(async () => {
            if (session) {
              keep(await firstValueFrom(store._service.useBerry(berry)), session);
            } else {
              const guest = await firstValueFrom(store._service.guestUseBerry(berry, guestToken()));
              keep(guest.inventory, session, guest);
            }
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
        if (!store._browser) {
          return 'failed';
        }
        const session = store._session.token();
        try {
          await store._queue.run(async () => {
            if (session) {
              keep(await firstValueFrom(store._service.discard(itemId, quantity)), session);
            } else {
              const guest = await firstValueFrom(
                store._service.guestDiscard(itemId, quantity, guestToken()),
              );
              keep(guest.inventory, session, guest);
            }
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
        if (!store._browser) {
          return failed;
        }
        const session = store._session.token();
        try {
          const rescue = await store._queue.run(async () => {
            if (session) {
              const answer = await firstValueFrom(store._service.rescue());
              keep(answer.inventory, session);
              return answer;
            }
            const answer = await firstValueFrom(store._service.guestRescue(guestToken()));
            keep(answer.inventory, session, answer);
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
        if (!store._browser || !items.length) {
          return { status: 'invalid' };
        }
        const session = store._session.token();
        try {
          return await store._queue.run(async () => {
            if (session) {
              const bought = await firstValueFrom(store._service.checkout(items, total));
              if (keep(bought.inventory, session)) {
                store._wallet.receive({ wallet: bought.wallet });
              }
              return { status: 'bought', charged: bought.charged, gifts: bought.gifts };
            }
            const bought = await firstValueFrom(
              store._service.guestCheckout(items, total, guestToken()),
            );
            keep(bought.inventory, session, bought);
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
          patchState(store, { inventory: null, berryEndsAt: null });
          void store.load();
        });
      });

      // The countdown of the berry ticks each second until it is over, only in the browser
      let ticking: ReturnType<typeof setInterval> | undefined;
      effect(() => {
        const endsAt = store.berryEndsAt();
        untracked(() => {
          clearInterval(ticking);
          if (!store._browser || endsAt === null) {
            return;
          }
          ticking = setInterval(() => {
            const now = Date.now();
            patchState(store, now >= endsAt ? { now, berryEndsAt: null } : { now });
          }, 1000);
        });
      });
      inject(DestroyRef).onDestroy(() => clearInterval(ticking));
    },
  }),
);
