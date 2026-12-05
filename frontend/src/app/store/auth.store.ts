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
import { AuthService } from '../services/auth.service';
import { SessionStorageService } from '../services/session-storage.service';

type AuthState = {
  pending: boolean;
  error: string | null;
};

const initialState: AuthState = { pending: false, error: null };

export function authErrorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'Something went wrong. Please try again';
  }
  switch (error.status) {
    case 0:
      return 'Could not reach the server. Please try again';
    case 400:
      return typeof error.error?.error === 'string'
        ? capitalize(error.error.error)
        : 'Please check the form';
    case 401:
      return 'Invalid username or password';
    case 409:
      return 'That username or email is already in use';
    default:
      return 'Something went wrong. Please try again';
  }
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const AuthStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => {
    const session = inject(SessionStorageService);
    return {
      _service: inject(AuthService),
      _router: inject(Router),
      _session: session,
      user: session.user,
    };
  }),
  withComputed(({ _session }) => ({
    isLoggedIn: computed(() => _session.token() !== null),
  })),
  withMethods((store) => {
    async function start(request: Observable<Session>): Promise<boolean> {
      patchState(store, { pending: true, error: null });
      try {
        store._session.save(await firstValueFrom(request));
        await store._router.navigateByUrl('/pokedex');
        return true;
      } catch (error) {
        patchState(store, { error: authErrorMessage(error) });
        return false;
      } finally {
        patchState(store, { pending: false });
      }
    }

    return {
      login(request: LoginRequest): Promise<boolean> {
        return start(store._service.login(request));
      },
      register(request: RegisterRequest): Promise<boolean> {
        return start(store._service.register(request));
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
