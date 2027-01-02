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
import { firstValueFrom, Observable } from 'rxjs';
import { Daycare, Hatch } from '../models/daycare.model';
import { DaycareService } from '../services/daycare.service';
import { RequestQueue } from '../services/request-queue';
import { SessionStorageService } from '../services/session-storage.service';
import { CaptureStore } from './capture.store';

type DaycareState = {
  /** What the server says about the daycare; `null` until it answers */
  daycare: Daycare | null;
  /** Only asked for once a screen needs it */
  requested: boolean;
  /** The last request for it failed and there is nothing to show */
  failed: boolean;
};

const initialState: DaycareState = { daycare: null, requested: false, failed: false };

/** Why the server did not do it; `null` when it could not be asked */
export type DaycareRefusal = { code: string | null };

export type HatchOutcome = Hatch | DaycareRefusal;

const refusalOf = (error: unknown): DaycareRefusal => ({
  code: error instanceof HttpErrorResponse ? (error.error?.code ?? null) : null,
});

/** The daycare of the account; visitors have none */
export const DaycareStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(DaycareService),
    _session: inject(SessionStorageService),
    _queue: inject(RequestQueue),
    _captures: inject(CaptureStore),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
  })),
  withComputed(({ daycare }) => ({
    loaded: computed(() => daycare() !== null),
    pairs: computed(() => daycare()?.pairs ?? []),
    mysteryEgg: computed(() => daycare()?.mysteryEgg ?? null),
    eggReady: computed(() => {
      const state = daycare();
      return (
        state?.mysteryEgg?.stage === 'ready' ||
        !!state?.pairs.some(({ stage }) => stage === 'ready')
      );
    }),
  })),
  withMethods((store) => {
    function keep(daycare: Daycare, session: string): void {
      if (store._session.token() === session) {
        patchState(store, { daycare, failed: false });
      }
    }

    async function load(): Promise<void> {
      const session = store._session.token();
      if (!store._browser || !store.requested() || !session) {
        return;
      }
      patchState(store, { failed: false });
      try {
        await store._queue.run(async () => {
          keep(await firstValueFrom(store._service.daycare()), session);
        });
      } catch {
        // What there was is kept: the next request tries again
        patchState(store, { failed: store.daycare() === null });
      }
    }

    /** Leaves or takes back a couple, which also changes what the Box allows */
    async function change(send: () => Observable<Daycare>): Promise<DaycareRefusal | null> {
      const session = store._session.token();
      if (!session) {
        return { code: null };
      }
      let refusal: DaycareRefusal | null = null;
      try {
        await store._queue.run(async () => {
          keep(await firstValueFrom(send()), session);
        });
      } catch (error) {
        refusal = refusalOf(error);
        await load();
      }
      store._captures.reloadCopies();
      return refusal;
    }

    /** Opens the egg of a couple or, with none, the mystery one */
    async function hatch(pairId: number | null): Promise<HatchOutcome> {
      const session = store._session.token();
      if (!session) {
        return { code: null };
      }
      try {
        const born = await store._queue.run(() =>
          firstValueFrom(
            pairId === null ? store._service.hatchMysteryEgg() : store._service.hatch(pairId),
          ),
        );
        keep(born.daycare, session);
        // A new Pokémon in the Boxes, which may be new to the Pokédex too
        store._captures.reload();
        store._captures.reloadCopies();
        return born;
      } catch (error) {
        await load();
        return refusalOf(error);
      }
    }

    return {
      load,
      hatch,
      /** A screen needs it: it is asked for now, and again each time */
      show(): void {
        if (store.requested()) {
          void load();
        } else {
          patchState(store, { requested: true });
        }
      },
      leave(copyIds: readonly number[]): Promise<DaycareRefusal | null> {
        return change(() => store._service.leave(copyIds));
      },
      takeBack(pairId: number): Promise<DaycareRefusal | null> {
        return change(() => store._service.takeBack(pairId));
      },
      /** Nothing changes in the Boxes: the egg is only opened later */
      async takeMysteryEgg(): Promise<DaycareRefusal | null> {
        const session = store._session.token();
        if (!session) {
          return { code: null };
        }
        try {
          await store._queue.run(async () => {
            keep(await firstValueFrom(store._service.takeMysteryEgg()), session);
          });
          return null;
        } catch (error) {
          await load();
          return refusalOf(error);
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      // Each session has its own daycare, asked for once something needs it
      effect(() => {
        store._session.token();
        store.requested();
        untracked(() => {
          patchState(store, { daycare: null, failed: false });
          void store.load();
        });
      });
    },
  }),
);
