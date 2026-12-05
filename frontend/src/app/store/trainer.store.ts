import { computed, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { TranslationKey } from '../i18n/translations';
import { TrainerChanges } from '../models/trainer.model';
import { SessionStorageService } from '../services/session-storage.service';
import { TrainerService } from '../services/trainer.service';
import { DEFAULT_SPRITE_ID } from '../transformer/trainer.transformer';

type TrainerState = {
  saving: boolean;
  saveError: TranslationKey | null;
};

const initialState: TrainerState = { saving: false, saveError: null };

/** How the logged in trainer looks. It is stored with their user, so it follows the session. */
export const TrainerStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(TrainerService),
    _session: inject(SessionStorageService),
  })),
  withComputed(({ _session }) => ({
    spriteId: computed(() => _session.user()?.trainerSprite ?? DEFAULT_SPRITE_ID),
    cardStyleId: computed(() => _session.user()?.cardStyle ?? null),
  })),
  withMethods((store) => ({
    dismissError(): void {
      patchState(store, { saveError: null });
    },
    /** The new look only shows once the API has saved it */
    async change(changes: TrainerChanges): Promise<void> {
      const token = store._session.token();
      if (!token || store.saving()) {
        return;
      }

      patchState(store, { saving: true, saveError: null });
      try {
        const user = await firstValueFrom(store._service.update(changes));
        if (store._session.token() === token) {
          store._session.save({ token, user });
        }
      } catch {
        patchState(store, { saveError: 'errors.saveTrainer' });
      } finally {
        patchState(store, { saving: false });
      }
    },
  })),
);
