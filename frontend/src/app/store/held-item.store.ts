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
import { TranslationKey } from '../i18n/translations';
import { PokemonCopy, TEAM_SIZE } from '../models/capture.model';
import { OwnedHeldItem } from '../models/held-item.model';
import { HeldItemService } from '../services/held-item.service';
import { SessionStorageService } from '../services/session-storage.service';
import { SoundService } from '../sound/sound.service';
import { CaptureStore } from './capture.store';
import { InventoryStore } from './inventory.store';

type HeldItemState = {
  /** What the server says the trainer has; `null` until it answers */
  items: readonly OwnedHeldItem[] | null;
  /** The items are only asked for once something needs them */
  requested: boolean;
  failed: boolean;
  /** While the server answers to a change */
  saving: boolean;
};

const initialState: HeldItemState = {
  items: null,
  requested: false,
  failed: false,
  saving: false,
};

const CODES: Record<string, TranslationKey> = {
  UNKNOWN_ITEM: 'heldItems.notOwned',
  ITEM_NOT_OWNED: 'heldItems.notOwned',
  ITEM_REPEATED: 'heldItems.repeated',
  COPY_RESERVED: 'errors.reserved',
};

function errorKey(error: unknown): TranslationKey {
  const code =
    error instanceof HttpErrorResponse ? (error.error as { code?: string } | null)?.code : null;
  return CODES[code ?? ''] ?? 'heldItems.failed';
}

/** What giving an item to a copy would do: who loses it, or why it cannot be */
export type HoldPlan = {
  /** The copy it comes from; `null` when it comes from the bag */
  from: PokemonCopy | null;
  problem: 'held' | 'reserved' | 'repeated' | 'notOwned' | null;
};

/**
 * The rules of the server, to say what will happen before it does: an item another copy holds comes
 * from it, a berry only when there is none left in the bag, and a team never repeats an item.
 */
export function planHold(
  copy: PokemonCopy,
  itemId: string,
  copies: readonly PokemonCopy[],
  inBag: number,
): HoldPlan {
  if (copy.reserved) {
    return { from: null, problem: 'reserved' };
  }
  if (copy.heldItem === itemId) {
    return { from: null, problem: 'held' };
  }
  const holders = copies.filter(({ heldItem }) => heldItem === itemId);
  const [from = null] = inBag
    ? []
    : holders
        .filter(({ reserved }) => !reserved)
        .sort((one, other) => (one.teamSlot ?? TEAM_SIZE) - (other.teamSlot ?? TEAM_SIZE));
  if (!inBag && !from) {
    return { from, problem: holders.length ? 'reserved' : 'notOwned' };
  }
  const repeated =
    copy.teamSlot !== null &&
    holders.some(({ id, teamSlot }) => teamSlot !== null && id !== from?.id);
  return { from, problem: repeated ? 'repeated' : null };
}

/**
 * The items to hold of the account and which Pokémon holds each one. The copies say it too, so
 * both change together, whatever changed them: equipping, or releasing or trading a Pokémon.
 */
export const HeldItemStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(HeldItemService),
    _session: inject(SessionStorageService),
    _captures: inject(CaptureStore),
    _inventory: inject(InventoryStore),
    _sound: inject(SoundService),
    _browser: isPlatformBrowser(inject(PLATFORM_ID)),
    _request: { last: 0 },
  })),
  withComputed(({ items, _captures }) => ({
    loaded: computed(() => items() !== null),
    /** What the trainer has of each item, by its name */
    owned: computed(
      (): ReadonlyMap<string, OwnedHeldItem> =>
        new Map((items() ?? []).map((item) => [item.id, item])),
    ),
    /** The copies that hold each item, those of the team first */
    holders: computed((): ReadonlyMap<string, PokemonCopy[]> => {
      const holders = new Map<string, PokemonCopy[]>();
      for (const copy of _captures.copies()) {
        if (copy.heldItem) {
          holders.set(copy.heldItem, [...(holders.get(copy.heldItem) ?? []), copy]);
        }
      }
      return holders;
    }),
    /** Who holds what, in one text that only changes when that does */
    _heldKey: computed(() =>
      _captures
        .copies()
        .filter(({ heldItem }) => heldItem)
        .map(({ id, heldItem }) => `${id}:${heldItem}`)
        .sort()
        .join(),
    ),
  })),
  withMethods((store) => {
    async function load(): Promise<void> {
      const token = store._session.token();
      if (!store._browser || !store.requested() || !token) {
        return;
      }
      const request = ++store._request.last;
      try {
        const { items } = await firstValueFrom(store._service.owned());
        // Only the last answer counts: an earlier one may be from before a change
        if (store._session.token() === token && request === store._request.last) {
          patchState(store, { items, failed: false });
          store._captures.receiveHeldItems(
            new Map(items.flatMap(({ id, copyIds }) => copyIds.map((copyId) => [copyId, id]))),
          );
        }
      } catch {
        if (store._session.token() === token && request === store._request.last) {
          patchState(store, { failed: true });
        }
      }
    }

    /** The berries that are held are not in the inventory, so it changes too */
    async function refresh(): Promise<void> {
      await Promise.all([load(), store._inventory.load()]);
    }

    return {
      load,
      refresh,
      /** Something needs the items: they are asked for now, and with each new session */
      show(): void {
        store._captures.loadCopies();
        if (store.requested()) {
          void load();
        } else {
          patchState(store, { requested: true });
        }
      },
      /** What giving that item to [copy] would do */
      plan(copy: PokemonCopy, itemId: string): HoldPlan {
        const inBag = store.owned().get(itemId)?.quantity ?? 0;
        return planHold(copy, itemId, store._captures.copies(), inBag);
      },
      /**
       * Gives [copy] an item to hold, or takes off the one it has with null. What went wrong, or
       * `null` once it is done.
       */
      async hold(copy: PokemonCopy, itemId: string | null): Promise<TranslationKey | null> {
        if (!store._browser || store.saving()) {
          return 'heldItems.failed';
        }
        patchState(store, { saving: true });
        try {
          await firstValueFrom(store._service.hold(copy.id, itemId));
          store._sound.play(itemId ? 'equip' : 'unequip');
          await refresh();
          return null;
        } catch (error) {
          // What it was based on may be old
          void refresh();
          return errorKey(error);
        } finally {
          patchState(store, { saving: false });
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      // Each session has its own items, asked for once something needs them
      effect(() => {
        store._session.token();
        store.requested();
        untracked(() => {
          patchState(store, { items: null, failed: false });
          void store.load();
        });
      });
      // A copy that left with its item, or that another one came for, has changed what there is
      effect(() => {
        const held = store._heldKey();
        untracked(() => {
          const known = (store.items() ?? [])
            .flatMap(({ id, copyIds }) => copyIds.map((copyId) => `${copyId}:${id}`))
            .sort()
            .join();
          if (store.loaded() && !store._captures.copiesLoading() && held !== known) {
            void store.refresh();
          }
        });
      });
    },
  }),
);
