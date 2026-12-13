import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { patchState, signalStore, withMethods, withProps, withState } from '@ngrx/signals';
import { firstValueFrom, Observable } from 'rxjs';
import { TranslationKey } from '../i18n/translations';
import { AdminResource } from '../models/admin.model';
import { AdminService } from '../services/admin.service';
import { authErrorKey } from './auth-errors';

/** The API asks for the password again: never confirmed, or the 15 minutes are over */
export const CONFIRMATION_REQUIRED = 428;

/** Thrown to the callers waiting for a password that was never typed */
export class ConfirmationCancelledError extends Error {
  constructor() {
    super('The admin password was not confirmed');
  }
}

type AdminState = {
  /** Until when this session may use the panel, in milliseconds since the epoch */
  confirmedUntil: number | null;
  /** The password dialog is open */
  asking: boolean;
  pending: boolean;
  error: TranslationKey | null;
  /** A saved batch on its way to the batch of the resources screen */
  loadedBatch: AdminResource[] | null;
};

const initialState: AdminState = {
  confirmedUntil: null,
  asking: false,
  pending: false,
  error: null,
  loadedBatch: null,
};

function statusOf(error: unknown): number | null {
  return error instanceof HttpErrorResponse ? error.status : null;
}

/**
 * The confirmation of the admin panel: the password typed again, which lasts 15 minutes and only
 * for this session. Requests go through `run`, which asks for the password on a 428 and then
 * tries again.
 */
export const AdminStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => ({
    _service: inject(AdminService),
    _router: inject(Router),
    /** Requests waiting for the password, settled once it is typed or the dialog is closed */
    _waiting: [] as { resolve: () => void; reject: (error: unknown) => void }[],
  })),
  withMethods((store) => {
    function settle(confirmed: boolean): void {
      const waiting = store._waiting.splice(0);
      waiting.forEach(({ resolve, reject }) =>
        confirmed ? resolve() : reject(new ConfirmationCancelledError()),
      );
    }

    function askPassword(): Promise<void> {
      patchState(store, { asking: true, confirmedUntil: null });
      return new Promise((resolve, reject) => store._waiting.push({ resolve, reject }));
    }

    /** Not an admin any more: out of the panel */
    async function leave(): Promise<void> {
      patchState(store, { asking: false, confirmedUntil: null });
      settle(false);
      await store._router.navigateByUrl('/');
    }

    return {
      /** Leaves a saved batch for the resources screen to start with */
      loadIntoBatch(resources: AdminResource[]): void {
        patchState(store, { loadedBatch: resources });
      },
      /** What was left for the resources screen, only once */
      takeLoadedBatch(): AdminResource[] | null {
        const loaded = store.loadedBatch();
        patchState(store, { loadedBatch: null });
        return loaded;
      },
      /** On entering the panel: asks for the password unless this session confirmed it */
      async start(): Promise<void> {
        try {
          const { expiresAt } = await firstValueFrom(store._service.confirmation());
          const until = expiresAt ? Date.parse(expiresAt) : null;
          if (until !== null && until > Date.now()) {
            patchState(store, { confirmedUntil: until });
          } else {
            patchState(store, { asking: true, confirmedUntil: null, error: null });
          }
        } catch (error) {
          if (statusOf(error) === 403) {
            await leave();
          }
        }
      },
      async confirm(password: string): Promise<boolean> {
        patchState(store, { pending: true, error: null });
        try {
          const { expiresAt } = await firstValueFrom(store._service.confirm(password));
          patchState(store, {
            asking: false,
            confirmedUntil: expiresAt ? Date.parse(expiresAt) : null,
          });
          settle(true);
          return true;
        } catch (error) {
          if (statusOf(error) === 403) {
            await leave();
            return false;
          }
          patchState(store, {
            error: statusOf(error) === 400 ? 'adminConfirm.wrongPassword' : authErrorKey(error),
          });
          return false;
        } finally {
          patchState(store, { pending: false });
        }
      },
      /** Closing the dialog without the password leaves the panel */
      async cancel(): Promise<void> {
        patchState(store, { error: null });
        await leave();
      },
      /**
       * Sends `request`, and when the API asks for the password, asks for it and sends it again.
       * Rejects with `ConfirmationCancelledError` when the dialog is closed instead.
       */
      async run<T>(request: () => Observable<T>): Promise<T> {
        for (;;) {
          try {
            return await firstValueFrom(request());
          } catch (error) {
            if (statusOf(error) === 403) {
              await leave();
            }
            if (statusOf(error) !== CONFIRMATION_REQUIRED) {
              throw error;
            }
            patchState(store, { error: null });
            await askPassword();
          }
        }
      },
    };
  }),
);
