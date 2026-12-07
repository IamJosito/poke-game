import { TranslationKey } from '../i18n/translations';
import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import { Router } from '@angular/router';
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
import { LoginRequest, RegisterRequest, Session } from '../models/auth.model';
import { PatchNotesService } from '../PatchNotes/patch-notes.service';
import { AuthDialogService } from '../services/auth-dialog.service';
import { AuthService } from '../services/auth.service';
import { CaptureService } from '../services/capture.service';
import { GuestProgressService } from '../services/guest-progress.service';
import { SessionStorageService } from '../services/session-storage.service';
import { TrainerStore } from './trainer.store';
import { WalletStore } from './wallet.store';

type AuthState = {
  /** The reminder that the progress is only in this browser, closed by the trainer */
  noticeDismissed: boolean;
  pending: boolean;
  error: TranslationKey | null;
};

const initialState: AuthState = {
  noticeDismissed: false,
  pending: false,
  error: null,
};

/** Validation messages of the API, which only answers in English */
const API_ERRORS: Record<string, TranslationKey> = {
  'username must have 3 to 30 letters, digits or underscores': 'errors.usernameRules',
  'email is not valid': 'errors.invalidEmail',
  'password must have at least 8 characters': 'errors.passwordTooShort',
  'password must not exceed 72 bytes': 'errors.passwordTooLong',
};

export function authErrorKey(error: unknown): TranslationKey {
  if (!(error instanceof HttpErrorResponse)) {
    return 'errors.unknown';
  }
  switch (error.status) {
    case 0:
      return 'errors.offline';
    case 400:
      return API_ERRORS[error.error?.error] ?? 'errors.checkForm';
    case 401:
      return 'errors.invalidCredentials';
    case 409:
      return 'errors.alreadyInUse';
    default:
      return 'errors.unknown';
  }
}

export const AuthStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => {
    const session = inject(SessionStorageService);
    return {
      _service: inject(AuthService),
      _router: inject(Router),
      _patchNotes: inject(PatchNotesService),
      _guest: inject(GuestProgressService),
      _captures: inject(CaptureService),
      _trainer: inject(TrainerStore),
      _wallet: inject(WalletStore),
      _dialog: inject(AuthDialogService),
      dialog: inject(AuthDialogService).dialog,
      _session: session,
      user: session.user,
    };
  }),
  withComputed(({ _session }) => ({
    isLoggedIn: computed(() => _session.token() !== null),
  })),
  withComputed(({ _session, _guest, noticeDismissed }) => ({
    /** Only worth saying once there is something to lose */
    showGuestNotice: computed(
      () => _session.token() === null && _guest.copies().length > 0 && !noticeDismissed(),
    ),
  })),
  withMethods((store) => {
    /**
     * What was caught without an account goes to the account. If that fails the copies stay in this
     * browser, and the next login tries again.
     */
    async function moveGuestCopies(token: string): Promise<void> {
      const copies = store._guest.copies();
      if (!copies.length) {
        return;
      }
      try {
        await firstValueFrom(
          store._captures.importCopies(
            token,
            copies.map(({ pokemonId }) => pokemonId),
            copies.flatMap((copy, index) => (copy.protected ? [index] : [])),
          ),
        );
        store._guest.clearCopies();
      } catch {
        // Kept in this browser
      }
    }

    /** A new account starts with the look the trainer chose while playing without one */
    function moveGuestLook(): void {
      const look = store._guest.trainer();
      if (Object.keys(look).length) {
        store._guest.clearTrainer();
        void store._trainer.change(look);
      }
    }

    async function start(
      request: Observable<Session>,
      onStarted: (session: Session) => void,
    ): Promise<boolean> {
      patchState(store, { pending: true, error: null });
      try {
        const session = await firstValueFrom(request);
        // Before the session is saved, so the captures and the wallet are asked for once with
        // everything in them
        await moveGuestCopies(session.token);
        await store._wallet.importGuest(session.token);
        store._session.save(session);
        store._dialog.close();
        onStarted(session);
        return true;
      } catch (error) {
        patchState(store, { error: authErrorKey(error) });
        return false;
      } finally {
        patchState(store, { pending: false });
      }
    }

    return {
      login(request: LoginRequest): Promise<boolean> {
        // The notes of a new version open once, over the page the user lands on
        return start(store._service.login(request), ({ user }) =>
          store._patchNotes.announceIfNew(user.id),
        );
      },
      register(request: RegisterRequest): Promise<boolean> {
        // A new account has nothing to catch up on
        return start(store._service.register(request), ({ user }) => {
          store._patchNotes.markSeen(user.id);
          moveGuestLook();
        });
      },
      /** Logs out locally even when the API cannot be reached. */
      async logout(): Promise<void> {
        try {
          await firstValueFrom(store._service.logout());
        } catch {
          // The session expires on its own
        }
        store._session.clear();
        await store._router.navigateByUrl('/');
      },
      openLogin(): void {
        store._dialog.open('login');
        patchState(store, { error: null });
      },
      openRegister(): void {
        store._dialog.open('register');
        patchState(store, { error: null });
      },
      closeDialog(): void {
        store._dialog.close();
        patchState(store, { error: null });
      },
      dismissGuestNotice(): void {
        patchState(store, { noticeDismissed: true });
      },
      clearError(): void {
        patchState(store, { error: null });
      },
      /** Refreshes the stored user; a rejected token is dropped by the interceptor. */
      async refresh(): Promise<void> {
        const token = store._session.token();
        if (!token) {
          return;
        }
        try {
          const user = await firstValueFrom(store._service.me());
          if (store._session.token() === token) {
            store._session.save({ token, user });
          }
        } catch {
          // Offline or rejected: the interceptor handles a rejected token
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      void store.refresh();
    },
  }),
);
