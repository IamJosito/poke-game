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
import { AuthService } from '../services/auth.service';
import { SessionStorageService } from '../services/session-storage.service';

type AuthState = {
  pending: boolean;
  error: TranslationKey | null;
};

const initialState: AuthState = { pending: false, error: null };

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
      _session: session,
      user: session.user,
    };
  }),
  withComputed(({ _session }) => ({
    isLoggedIn: computed(() => _session.token() !== null),
  })),
  withMethods((store) => {
    async function start(
      request: Observable<Session>,
      onStarted: (session: Session) => void,
    ): Promise<boolean> {
      patchState(store, { pending: true, error: null });
      try {
        const session = await firstValueFrom(request);
        store._session.save(session);
        await store._router.navigateByUrl('/');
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
        return start(store._service.register(request), ({ user }) =>
          store._patchNotes.markSeen(user.id),
        );
      },
      /** Logs out locally even when the API cannot be reached. */
      async logout(): Promise<void> {
        try {
          await firstValueFrom(store._service.logout());
        } catch {
          // The session expires on its own
        }
        store._session.clear();
        await store._router.navigateByUrl('/login');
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
