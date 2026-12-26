import { DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { patchState, signalStore, withMethods, withProps, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { BattleZones } from '../models/battle-zone.model';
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
  withMethods((store) => ({
    /** The new zones are told as seen once they are here, so they are not new in the next visit */
    async load(): Promise<void> {
      patchState(store, initialState);
      try {
        // A page left before the answer has shown nothing, so nothing has been seen
        const list = await firstValueFrom(
          store._service.zones().pipe(takeUntilDestroyed(store._destroyRef)),
          { defaultValue: null },
        );
        if (!list) {
          return;
        }
        patchState(store, { list });
      } catch {
        patchState(store, { failed: true });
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
