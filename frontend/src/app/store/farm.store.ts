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
import { firstValueFrom, Observable } from 'rxjs';
import { CollectedItem, Collection, Farm } from '../models/farm.model';
import { FarmService } from '../services/farm.service';
import { RequestQueue } from '../services/request-queue';
import { SessionStorageService } from '../services/session-storage.service';
import { CaptureStore } from './capture.store';
import { WorkshopStore } from './workshop.store';

type FarmState = {
  /** What the server says about the farm; `null` until it answers */
  farm: Farm | null;
  /** When it answered, by the clock of this device, which the countdowns start from */
  receivedAt: number;
  /** The time the countdowns go by, ticking while a tree is growing */
  now: number;
  /** Only asked for once a screen needs it */
  requested: boolean;
  /** The last request for it failed and there is nothing to show */
  failed: boolean;
};

const initialState: FarmState = {
  farm: null,
  receivedAt: 0,
  now: 0,
  requested: false,
  failed: false,
};

/** A tree as it is right now */
export type GrowingTree = {
  slot: number;
  itemId: string;
  secondsLeft: number;
  ready: boolean;
  /** From 0 to 100 */
  progress: number;
};

/** `rejected`: the server does not allow it as things are */
export type FarmOutcome = 'done' | 'rejected' | 'failed';

export type CollectOutcome =
  { status: 'collected'; collected: CollectedItem[] } | { status: 'rejected' | 'failed' };

const outcomeOf = (error: unknown): 'rejected' | 'failed' =>
  error instanceof HttpErrorResponse && (error.status === 409 || error.status === 404)
    ? 'rejected'
    : 'failed';

/** The apricorn farm of the account; visitors have none */
export const FarmStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(FarmService),
    _session: inject(SessionStorageService),
    _queue: inject(RequestQueue),
    _captures: inject(CaptureStore),
    _workshop: inject(WorkshopStore),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
  })),
  withComputed(({ farm, receivedAt, now }) => ({
    loaded: computed(() => farm() !== null),
    trees: computed((): GrowingTree[] => {
      const state = farm();
      const elapsed = Math.max(0, now() - receivedAt()) / 1000;
      return (state?.trees ?? []).map(({ slot, itemId, secondsLeft }) => {
        const left = Math.max(0, Math.ceil(secondsLeft - elapsed));
        const grown = 1 - left / (state!.secondsPerTree || 1);
        return {
          slot,
          itemId,
          secondsLeft: left,
          ready: left === 0,
          progress: Math.round(Math.min(Math.max(grown, 0), 1) * 100),
        };
      });
    }),
    workers: computed(() => farm()?.workers ?? []),
    maxWorkers: computed(() => farm()?.maxWorkers ?? 0),
    secondsPerTree: computed(() => farm()?.secondsPerTree ?? 0),
    fasterPercent: computed(() => farm()?.fasterPercent ?? 0),
    autoHarvest: computed(() => farm()?.autoHarvest ?? false),
  })),
  withComputed(({ trees, workers, maxWorkers }) => ({
    readyCount: computed(() => trees().filter(({ ready }) => ready).length),
    freeSlots: computed(() => Math.max(0, maxWorkers() - workers().length)),
  })),
  withMethods((store) => {
    function keep(farm: Farm, session: string): boolean {
      if (store._session.token() !== session) {
        return false;
      }
      const now = Date.now();
      patchState(store, { farm, receivedAt: now, now, failed: false });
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
          keep(await firstValueFrom(store._service.farm()), session);
        });
      } catch {
        // What there was is kept: the next request tries again
        patchState(store, { failed: store.farm() === null });
      }
    }

    /** Changes who works, which also changes what the Box allows */
    async function change(send: () => Observable<Farm>): Promise<FarmOutcome> {
      const session = store._session.token();
      if (!session) {
        return 'failed';
      }
      let outcome: FarmOutcome = 'done';
      try {
        await store._queue.run(async () => {
          keep(await firstValueFrom(send()), session);
        });
      } catch (error) {
        outcome = outcomeOf(error);
        await load();
      }
      store._captures.reloadCopies();
      return outcome;
    }

    async function harvest(send: () => Observable<Collection>): Promise<CollectOutcome> {
      const session = store._session.token();
      if (!session) {
        return { status: 'failed' };
      }
      try {
        const answer = await store._queue.run(() => firstValueFrom(send()));
        if (keep(answer.farm, session)) {
          // The apricorns are materials of the Bag and the Workshop
          void store._workshop.load();
        }
        return { status: 'collected', collected: answer.collected };
      } catch (error) {
        // The server knows best how the trees are
        await load();
        return { status: outcomeOf(error) };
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
      addWorkers(copyIds: readonly number[]): Promise<FarmOutcome> {
        return change(() => store._service.addWorkers(copyIds));
      },
      removeWorker(copyId: number): Promise<FarmOutcome> {
        return change(() => store._service.removeWorker(copyId));
      },
      collect(slot: number): Promise<CollectOutcome> {
        return harvest(() => store._service.collect(slot));
      },
      collectAll(): Promise<CollectOutcome> {
        return harvest(() => store._service.collectAll());
      },
    };
  }),
  withHooks({
    onInit(store) {
      // Each session has its own farm, asked for once something needs it
      effect(() => {
        store._session.token();
        store.requested();
        untracked(() => {
          patchState(store, { farm: null, failed: false });
          void store.load();
        });
      });

      // The countdowns tick each second while a tree grows. The server is not asked meanwhile, but
      // when a tree that is collected by itself gets ready
      let ticking: ReturnType<typeof setInterval> | undefined;
      effect(() => {
        const farm = store.farm();
        const receivedAt = store.receivedAt();
        untracked(() => {
          clearInterval(ticking);
          const growing = (farm?.trees ?? []).map((tree) => tree.secondsLeft).filter((s) => s > 0);
          const longest = Math.max(0, ...growing);
          if (!store._browser || longest === 0) {
            return;
          }
          const end = receivedAt + longest * 1000;
          let harvest = farm?.autoHarvest ? receivedAt + Math.min(...growing) * 1000 : Infinity;
          ticking = setInterval(() => {
            const now = Date.now();
            patchState(store, { now });
            if (now >= harvest) {
              // Asked once: the answer starts the countdowns again
              harvest = Infinity;
              void store.load();
              void store._workshop.load();
            }
            if (now >= end) {
              clearInterval(ticking);
            }
          }, 1000);
        });
      });
      inject(DestroyRef).onDestroy(() => clearInterval(ticking));
    },
  }),
);
