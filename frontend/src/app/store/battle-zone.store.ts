import { computed, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  patchState,
  signalStore,
  withComputed,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { BattleZones, ZoneId } from '../models/battle-zone.model';
import { PokemonType } from '../models/pokemon-detail.model';
import { BattleZoneService } from '../services/battle-zone.service';

type BattleZoneState = {
  /** What the server said when the page was opened, with the zones that were new then */
  list: BattleZones | null;
  failed: boolean;
};

const initialState: BattleZoneState = { list: null, failed: false };

/** The zones of the battles. Provided by their page, so each visit asks for them again */
export const BattleZoneStore = signalStore(
  withState(initialState),
  withProps(() => ({
    _service: inject(BattleZoneService),
    _destroyRef: inject(DestroyRef),
  })),
  withComputed(({ list }) => ({
    /** How many zones there are and how many are open, or null until they are told */
    count: computed(() => {
      const zones = list()?.zones;
      return zones ? { open: zones.filter(({ open }) => open).length, all: zones.length } : null;
    }),
  })),
  withMethods((store) => ({
    /** Asks for the zones without showing them, so the new ones stay new; whether they came */
    async read(): Promise<boolean> {
      patchState(store, initialState);
      try {
        // A page left before the answer has shown nothing, so nothing has been seen
        const list = await firstValueFrom(
          store._service.zones().pipe(takeUntilDestroyed(store._destroyRef)),
          { defaultValue: null },
        );
        patchState(store, { list });
        return list !== null;
      } catch {
        patchState(store, { failed: true });
        return false;
      }
    },
  })),
  withMethods((store) => ({
    /** Puts the lure of a zone, which is shown once the server has it; whether it could */
    async putLure(zone: ZoneId, type: PokemonType): Promise<boolean> {
      try {
        await firstValueFrom(store._service.lure(zone, type), { defaultValue: undefined });
      } catch {
        return false;
      }
      const list = store.list();
      if (list) {
        patchState(store, { list: { ...list, lures: { ...list.lures, [zone]: type } } });
      }
      return true;
    },
    /** The new zones are told as seen once they are here, so they are not new in the next visit */
    async load(): Promise<void> {
      if (!(await store.read())) {
        return;
      }
      try {
        await firstValueFrom(store._service.see(), { defaultValue: undefined });
      } catch {
        // They will be new again in the next visit
      }
    },
  })),
);
