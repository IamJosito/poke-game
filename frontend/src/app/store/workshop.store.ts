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
import { Crafted, GridSlot, Workshop, WorkshopItem } from '../models/workshop.model';
import { RequestQueue } from '../services/request-queue';
import { SessionStorageService } from '../services/session-storage.service';
import { WorkshopService } from '../services/workshop.service';

type WorkshopState = {
  /** What the server says the trainer has; `null` until it answers */
  workshop: Workshop | null;
  /** Only asked for once something needs it */
  requested: boolean;
  /** The last request for it failed and there is nothing to show */
  failed: boolean;
  /** Materials last put on the table, the latest first; forgotten on reload */
  recent: readonly string[];
};

const RECENT_MAX = 3;

const initialState: WorkshopState = {
  workshop: null,
  requested: false,
  failed: false,
  recent: [],
};

/** `noRecipe`: nothing is made like that. `itemLimit`: the balls would not fit */
export type CraftOutcome =
  { status: 'crafted'; crafted: Crafted } | { status: 'noRecipe' | 'itemLimit' | 'failed' };

/** `already`: it was unlocked before. `none`: there was no item of that recipe */
export type UnlockOutcome = 'unlocked' | 'already' | 'none' | 'failed';

const quantities = (items: WorkshopItem[] = []): ReadonlyMap<string, number> =>
  new Map(items.map(({ itemId, quantity }) => [itemId, quantity]));

const statusOf = (error: unknown) => (error instanceof HttpErrorResponse ? error.status : null);

/** The materials, recipe items and unlocked recipes of the account; visitors have none */
export const WorkshopStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(WorkshopService),
    _session: inject(SessionStorageService),
    _queue: inject(RequestQueue),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
  })),
  withComputed(({ workshop }) => ({
    loaded: computed(() => workshop() !== null),
    /** Units of each material */
    materials: computed(() => quantities(workshop()?.materials)),
    /** Units of each recipe item */
    recipeItems: computed(() => quantities(workshop()?.recipeItems)),
    unlocked: computed((): ReadonlySet<string> => new Set(workshop()?.unlockedRecipes ?? [])),
  })),
  withMethods((store) => {
    async function load(): Promise<void> {
      const session = store._session.token();
      if (!store._browser || !store.requested() || !session) {
        return;
      }
      patchState(store, { failed: false });
      try {
        await store._queue.run(async () => {
          const workshop = await firstValueFrom(store._service.workshop());
          // The session may have changed while the answer was on its way
          if (store._session.token() === session) {
            patchState(store, { workshop });
          }
        });
      } catch {
        // What there was is kept: the next request tries again
        patchState(store, { failed: store.workshop() === null });
      }
    }

    return {
      load,
      /** Something needs it: it is asked for now and with each new session */
      show(): void {
        patchState(store, { requested: true });
      },
      /** Materials were put on the table, the first of them being the latest */
      use(itemIds: readonly string[]): void {
        const recent = [...new Set([...itemIds, ...store.recent()])].slice(0, RECENT_MAX);
        patchState(store, { recent });
      },
      /** Crafts what the table makes. The caller reloads once it has updated its table */
      async craft(grid: readonly (GridSlot | null)[]): Promise<CraftOutcome> {
        try {
          const crafted = await store._queue.run(() => firstValueFrom(store._service.craft(grid)));
          return { status: 'crafted', crafted };
        } catch (error) {
          const status = statusOf(error);
          return {
            status: status === 422 ? 'noRecipe' : status === 409 ? 'itemLimit' : 'failed',
          };
        }
      },
      /** Spends a recipe item, and reloads what there is whatever the answer */
      async unlock(ball: string): Promise<UnlockOutcome> {
        let outcome: UnlockOutcome = 'unlocked';
        try {
          await store._queue.run(() => firstValueFrom(store._service.unlock(ball)));
        } catch (error) {
          const status = statusOf(error);
          outcome = status === 409 ? 'already' : status === 404 ? 'none' : 'failed';
        }
        await load();
        return outcome;
      },
    };
  }),
  withHooks({
    onInit(store) {
      // Each session has its own, asked for once something needs it
      effect(() => {
        store._session.token();
        store.requested();
        untracked(() => {
          patchState(store, { workshop: null, failed: false, recent: [] });
          void store.load();
        });
      });
    },
  }),
);
