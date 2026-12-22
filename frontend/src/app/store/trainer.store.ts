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
import { GuestProgressService } from '../services/guest-progress.service';
import { SessionStorageService } from '../services/session-storage.service';
import { TrainerService } from '../services/trainer.service';
import { SoundService } from '../sound/sound.service';
import { ThemeService } from '../theme/theme.service';
import { DEFAULT_SPRITE_ID } from '../transformer/trainer.transformer';

type TrainerState = {
  saving: boolean;
  saveError: TranslationKey | null;
};

const initialState: TrainerState = { saving: false, saveError: null };

/**
 * How the trainer looks. With an account it is stored with their user, so it follows the
 * session; without one it stays in this browser.
 */
export const TrainerStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(TrainerService),
    _session: inject(SessionStorageService),
    _guest: inject(GuestProgressService),
    /** The theme of the app the trainer wears; Kanto until they choose another */
    themeId: inject(ThemeService).worn,
    /** The sound pack the trainer hears; Aventura until they choose another */
    soundStyleId: inject(SoundService).style,
  })),
  withComputed(({ _session, _guest }) => ({
    spriteId: computed(
      () =>
        (_session.token() ? _session.user()?.trainerSprite : _guest.trainer().trainerSprite) ??
        DEFAULT_SPRITE_ID,
    ),
    cardStyleId: computed(
      () => (_session.token() ? _session.user()?.cardStyle : _guest.trainer().cardStyle) ?? null,
    ),
  })),
  withMethods((store) => ({
    dismissError(): void {
      patchState(store, { saveError: null });
    },
    /** With an account the new look only shows once the API has saved it; without one it is kept here */
    async change(changes: TrainerChanges): Promise<void> {
      const token = store._session.token();
      if (!token) {
        store._guest.setTrainer(changes);
        return;
      }
      if (store.saving()) {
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
