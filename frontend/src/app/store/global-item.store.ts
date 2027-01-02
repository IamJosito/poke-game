import { isPlatformBrowser } from '@angular/common';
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
import { GlobalItem, GlobalItemId } from '../models/global-item.model';
import { GlobalItemService } from '../services/global-item.service';
import { RequestQueue } from '../services/request-queue';
import { SessionStorageService } from '../services/session-storage.service';

type GlobalItemState = {
  /** What the server says; `null` until it answers */
  items: readonly GlobalItem[] | null;
  /** Only asked for once something needs them */
  requested: boolean;
  failed: boolean;
};

const initialState: GlobalItemState = { items: null, requested: false, failed: false };

/**
 * The global items of the account. A switch answers at once and goes back if the server fails; the
 * changes are sent one after the other, so the last press is the one that stays.
 */
export const GlobalItemStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(GlobalItemService),
    _session: inject(SessionStorageService),
    // Its own, so no other screen waits behind these
    _queue: new RequestQueue(),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
    /** What the server last said of each one, and how many changes of it are on their way */
    _saved: new Map<GlobalItemId, boolean>(),
    _pending: new Map<GlobalItemId, number>(),
  })),
  withComputed(({ items }) => ({
    loaded: computed(() => items() !== null),
    owned: computed(
      (): ReadonlySet<string> =>
        new Set((items() ?? []).filter(({ owned }) => owned).map(({ id }) => id)),
    ),
  })),
  withMethods((store) => {
    /** What the server says, but for those with a change still on its way */
    function receive(items: readonly GlobalItem[]): void {
      items.forEach(({ id, enabled }) => store._saved.set(id, enabled));
      patchState(store, {
        failed: false,
        items: items.map((item) =>
          store._pending.get(item.id)
            ? { ...item, enabled: enabledOf(item.id) ?? item.enabled }
            : item,
        ),
      });
    }

    function enabledOf(id: GlobalItemId): boolean | undefined {
      return store.items()?.find((item) => item.id === id)?.enabled;
    }

    function show(id: GlobalItemId, enabled: boolean): void {
      patchState(store, {
        items: store.items()?.map((item) => (item.id === id ? { ...item, enabled } : item)) ?? null,
      });
    }

    async function load(): Promise<void> {
      const session = store._session.token();
      if (!store._browser || !store.requested() || !session) {
        return;
      }
      patchState(store, { failed: false });
      try {
        await store._queue.run(async () => {
          const { items } = await firstValueFrom(store._service.items());
          if (store._session.token() === session) {
            receive(items);
          }
        });
      } catch {
        patchState(store, { failed: store.items() === null });
      }
    }

    return {
      load,
      /** Something needs them: they are asked for now and with each new session */
      show(): void {
        if (store.requested()) {
          void load();
        } else {
          patchState(store, { requested: true });
        }
      },
      /** Whether the server took it */
      async enable(id: GlobalItemId, enabled: boolean): Promise<boolean> {
        const session = store._session.token();
        store._pending.set(id, (store._pending.get(id) ?? 0) + 1);
        show(id, enabled);
        const settle = () => store._pending.set(id, store._pending.get(id)! - 1);
        try {
          await store._queue.run(async () => {
            const { items } = await firstValueFrom(store._service.enable(id, enabled));
            settle();
            if (store._session.token() === session) {
              receive(items);
            }
          });
          return true;
        } catch {
          settle();
          if (store._session.token() === session && !store._pending.get(id)) {
            show(id, store._saved.get(id) ?? !enabled);
          }
          return false;
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      effect(() => {
        store._session.token();
        store.requested();
        untracked(() => {
          store._saved.clear();
          patchState(store, { items: null, failed: false });
          void store.load();
        });
      });
    },
  }),
);
