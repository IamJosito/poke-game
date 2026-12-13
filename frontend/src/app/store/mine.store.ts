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
import { dig, isOver } from '../Idle/Mine/board';
import {
  Board,
  BoardLayout,
  ExpeditionAnswer,
  ExpeditionResult,
  Mine,
  PickaxeId,
} from '../models/mine.model';
import { MineService } from '../services/mine.service';
import { RequestQueue } from '../services/request-queue';
import { SessionStorageService } from '../services/session-storage.service';
import { PriceStore } from './price.store';
import { WalletStore } from './wallet.store';
import { WorkshopStore } from './workshop.store';

/** An expedition that just ended, with the rock as it was left */
export type Finished = { board: Board; result: ExpeditionResult };

type MineState = {
  /** What the server says about the mine; `null` until it answers */
  mine: Mine | null;
  /** The rock of the open expedition, ahead of the server while hits are on their way */
  board: Board | null;
  finished: Finished | null;
  /** When the energy was read, by the clock of this device */
  receivedAt: number;
  /** The time the countdown goes by, ticking while energy is missing */
  now: number;
  /** Only asked for once a screen needs it */
  requested: boolean;
  /** The last request for it failed and there is nothing to show */
  failed: boolean;
};

const initialState: MineState = {
  mine: null,
  board: null,
  finished: null,
  receivedAt: 0,
  now: 0,
  requested: false,
  failed: false,
};

export type StartOutcome = 'started' | 'noEnergy' | 'failed';

export type BuyOutcome =
  'bought' | 'notEnoughMoney' | 'missingMaterials' | 'priceChanged' | 'rejected' | 'failed';

/** The mine of the account; visitors have none */
export const MineStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(MineService),
    _session: inject(SessionStorageService),
    _queue: inject(RequestQueue),
    _wallet: inject(WalletStore),
    _workshop: inject(WorkshopStore),
    _prices: inject(PriceStore),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
  })),
  withComputed(({ mine, receivedAt, now }) => {
    /** The energy as it is now: it refills by itself, with no need to ask */
    const energy = computed(() => {
      const state = mine();
      if (!state) {
        return { amount: 0, secondsToNext: 0 };
      }
      const elapsed = Math.floor(Math.max(0, now() - receivedAt()) / 1000);
      const { secondsToNext, refillSeconds, energyRegen, maxEnergy } = state;
      const refills =
        secondsToNext && elapsed >= secondsToNext
          ? 1 + Math.floor((elapsed - secondsToNext) / refillSeconds)
          : 0;
      const amount = Math.min(maxEnergy, state.energy + refills * energyRegen);
      return {
        amount,
        secondsToNext: amount >= maxEnergy ? 0 : secondsToNext + refills * refillSeconds - elapsed,
      };
    });
    return {
      loaded: computed(() => mine() !== null),
      energy: computed(() => energy().amount),
      secondsToNext: computed(() => energy().secondsToNext),
      pickaxes: computed(() => mine()?.pickaxes ?? []),
      equipped: computed(() => mine()?.equipped ?? 'wood'),
      odds: computed(() => mine()?.odds ?? []),
    };
  }),
  withMethods((store) => {
    function keep(mine: Mine, session: string): boolean {
      if (store._session.token() !== session) {
        return false;
      }
      const now = Date.now();
      patchState(store, { mine, board: mine.expedition, receivedAt: now, now, failed: false });
      return true;
    }

    async function load(): Promise<void> {
      const session = store._session.token();
      if (!store._browser || !store.requested() || !session) {
        return;
      }
      patchState(store, { failed: false });
      try {
        await store._queue.run(async () => {
          keep(await firstValueFrom(store._service.mine()), session);
        });
      } catch {
        // What there was is kept: the next request tries again
        patchState(store, { failed: store.mine() === null });
      }
    }

    /** The expedition is over: what it gave is in the bag */
    function finish(board: Board, answer: ExpeditionAnswer, session: string): void {
      if (answer.result && keep(answer.mine, session)) {
        patchState(store, { finished: { board, result: answer.result } });
        void store._workshop.load();
      }
    }

    return {
      load,
      /** A screen needs it: it is asked for now, and again each time */
      show(): void {
        if (store.requested()) {
          void load();
        } else {
          patchState(store, { requested: true });
        }
      },
      async start(layout: BoardLayout): Promise<StartOutcome> {
        const session = store._session.token();
        if (!session) {
          return 'failed';
        }
        patchState(store, { finished: null });
        try {
          await store._queue.run(async () => {
            keep(await firstValueFrom(store._service.start(layout)), session);
          });
          return 'started';
        } catch (error) {
          await load();
          const code = error instanceof HttpErrorResponse ? error.error?.code : null;
          return code === 'NO_ENERGY' ? 'noEnergy' : 'failed';
        }
      },
      /** A hit of the pickaxe, shown at once. `false` when the server did not take it */
      async hit(cell: number): Promise<boolean> {
        const session = store._session.token();
        const before = store.board();
        if (!session || !before || isOver(before)) {
          return true;
        }
        const board = dig(before, cell);
        patchState(store, { board });
        try {
          const answer = await store._queue.run(() => firstValueFrom(store._service.hit(cell)));
          finish(board, answer, session);
          return true;
        } catch {
          // The server knows how the rock is
          await load();
          return false;
        }
      },
      async leave(): Promise<boolean> {
        const session = store._session.token();
        if (!session || !store.board()) {
          return false;
        }
        try {
          const answer = await store._queue.run(() => firstValueFrom(store._service.leave()));
          // Read after the hits that were still on their way
          const board = store.board();
          if (board) {
            finish(board, answer, session);
          }
          return true;
        } catch {
          await load();
          return false;
        }
      },
      closeResult(): void {
        patchState(store, { finished: null });
      },
      async buy(pickaxe: PickaxeId): Promise<BuyOutcome> {
        const session = store._session.token();
        const price = store.pickaxes().find(({ id }) => id === pickaxe)?.price;
        if (!session || price === undefined) {
          return 'failed';
        }
        try {
          await store._queue.run(async () => {
            keep(await firstValueFrom(store._service.buy(pickaxe, price)), session);
          });
        } catch (error) {
          await load();
          const status = error instanceof HttpErrorResponse ? error.status : null;
          if (status === 402) {
            return 'notEnoughMoney';
          }
          if (status !== 409) {
            return 'failed';
          }
          const code = (error as HttpErrorResponse).error?.code;
          if (code === 'PRICE_CHANGED') {
            return 'priceChanged';
          }
          return code === 'MISSING_MATERIALS' ? 'missingMaterials' : 'rejected';
        }
        // Money and materials were spent
        void store._wallet.load();
        void store._workshop.load();
        return 'bought';
      },
      async equip(pickaxe: PickaxeId): Promise<boolean> {
        const session = store._session.token();
        if (!session) {
          return false;
        }
        try {
          await store._queue.run(async () => {
            keep(await firstValueFrom(store._service.equip(pickaxe)), session);
          });
          return true;
        } catch {
          await load();
          return false;
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      // Each session has its own mine, asked for once something needs it
      effect(() => {
        store._session.token();
        store.requested();
        untracked(() => {
          patchState(store, { mine: null, board: null, finished: null, failed: false });
          void store.load();
        });
      });

      // The prices of the pickaxes come with the mine
      effect(() => {
        if (store._prices.version()) {
          untracked(() => void store.load());
        }
      });

      // The countdown ticks each second while energy is missing
      let ticking: ReturnType<typeof setInterval> | undefined;
      effect(() => {
        const mine = store.mine();
        untracked(() => {
          clearInterval(ticking);
          if (!store._browser || !mine?.secondsToNext) {
            return;
          }
          ticking = setInterval(() => {
            patchState(store, { now: Date.now() });
            if (store.energy() >= mine.maxEnergy) {
              clearInterval(ticking);
            }
          }, 1000);
        });
      });
      inject(DestroyRef).onDestroy(() => clearInterval(ticking));
    },
  }),
);
