import { TranslationKey } from '../i18n/translations';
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
import {
  LoginRequest,
  PendingRegistration,
  RegisterRequest,
  roleOf,
  Session,
} from '../models/auth.model';
import { PatchNotesService } from '../PatchNotes/patch-notes.service';
import { AuthService } from '../services/auth.service';
import { CaptureService } from '../services/capture.service';
import { ToastService } from '../shared/Toast/toast.service';
import { GuestProgressService } from '../services/guest-progress.service';
import { LanguageService } from '../services/language.service';
import { SessionStorageService } from '../services/session-storage.service';
import { TrainerStore } from './trainer.store';
import { WalletStore } from './wallet.store';
import { authErrorKey, retryAfterSeconds } from './auth-errors';

export { authErrorKey } from './auth-errors';

/** A registration waiting for the code emailed to `email` */
export type Verification = {
  registrationToken: string;
  email: string;
  /** When another code can be asked for, in milliseconds since the epoch */
  resendAt: number;
};

type AuthState = {
  /** The reminder that the progress is only in this browser, closed by the trainer */
  noticeDismissed: boolean;
  pending: boolean;
  error: TranslationKey | null;
  /** Set between asking for the code and typing it in */
  verification: Verification | null;
  /** Whether the code on screen is a new one, to say so */
  codeResent: boolean;
};

const initialState: AuthState = {
  noticeDismissed: false,
  pending: false,
  error: null,
  verification: null,
  codeResent: false,
};

/** The full-screen pages to log in, sign up or recover the password */
export function isAccessUrl(url: string): boolean {
  return /^\/(login|register)(?:[/?#]|$)/.test(url);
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
      _toasts: inject(ToastService),
      _trainer: inject(TrainerStore),
      _wallet: inject(WalletStore),
      _language: inject(LanguageService),
      _session: session,
      user: session.user,
    };
  }),
  withComputed(({ _session }) => ({
    isLoggedIn: computed(() => _session.token() !== null),
    /** Only an ADMIN sees the admin panel; the API checks it again on every request */
    isAdmin: computed(() => roleOf(_session.user()) === 'ADMIN'),
    /** A TESTER only gets the saved batches of the panel */
    isTester: computed(() => roleOf(_session.user()) === 'TESTER'),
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
        const { notStored, notStoredSeals = [] } = await firstValueFrom(
          store._captures.importCopies(
            token,
            copies.map((copy) => ({
              seal: copy.seal!,
              protected: copy.protected,
              nickname: copy.nickname,
              teamSlot: copy.teamSlot,
            })),
          ),
        );
        // What could not be stored stays in this browser, and the next login tries again
        const sent = new Set(copies.map(({ seal }) => seal));
        const left = new Set(notStoredSeals);
        store._guest.setCopies(
          store._guest.copies().filter(({ seal }) => !sent.has(seal) || left.has(seal!)),
        );
        if (notStored > 0) {
          store._toasts.error(
            store._language.translate('capture.importLeftOut', { count: notStored }),
          );
        }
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

    function awaitCode(email: string, pending: PendingRegistration, resent: boolean): void {
      patchState(store, {
        codeResent: resent,
        verification: {
          registrationToken: pending.registrationToken,
          email,
          resendAt: Date.now() + pending.resendAfterSeconds * 1000,
        },
      });
    }

    /** The page the trainer was on when the access screen opened: it is where they go back to */
    let returnUrl = '/';

    function openAccess(path: string): void {
      const current = store._router.url;
      if (!isAccessUrl(current)) {
        returnUrl = current;
      }
      patchState(store, { error: null });
      void store._router.navigateByUrl(path);
    }

    function leave(): Promise<boolean> {
      return store._router.navigateByUrl(returnUrl);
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
        // The wallet first: the Pokémon of its starting batch are only taken once it is claimed
        await store._wallet.importGuest(session.token);
        await moveGuestCopies(session.token);
        store._session.save(session);
        void leave();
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
      /** Asks for the code; the account is created by `verifyCode`. */
      async register(request: RegisterRequest): Promise<boolean> {
        patchState(store, { pending: true, error: null });
        const email = request.email;
        try {
          const pending = await firstValueFrom(
            store._service.register({ ...request, language: store._language.language() }),
          );
          awaitCode(email, pending, false);
          return true;
        } catch (error) {
          patchState(store, { error: authErrorKey(error) });
          return false;
        } finally {
          patchState(store, { pending: false });
        }
      },
      /** The right code creates the account and logs it in. */
      verifyCode(code: string): Promise<boolean> {
        const verification = store.verification();
        if (!verification) {
          return Promise.resolve(false);
        }
        const request = { registrationToken: verification.registrationToken, code };
        // A new account has nothing to catch up on
        return start(store._service.verify(request), ({ user }) => {
          patchState(store, { verification: null, codeResent: false });
          store._patchNotes.markSeen(user.id);
          moveGuestLook();
        });
      },
      /** A new code, which replaces the one sent before. */
      async resendCode(): Promise<boolean> {
        const verification = store.verification();
        if (!verification) {
          return false;
        }
        patchState(store, { pending: true, error: null });
        try {
          const pending = await firstValueFrom(
            store._service.resend({
              registrationToken: verification.registrationToken,
              email: verification.email,
              language: store._language.language(),
            }),
          );
          awaitCode(verification.email, pending, true);
          return true;
        } catch (error) {
          const wait = retryAfterSeconds(error);
          patchState(store, {
            error: authErrorKey(error),
            codeResent: false,
            // The countdown follows what the API asks for
            verification:
              wait === null
                ? verification
                : { ...verification, resendAt: Date.now() + wait * 1000 },
          });
          return false;
        } finally {
          patchState(store, { pending: false });
        }
      },
      /** Back to the form, to fix the email or start over */
      editRegistration(): void {
        patchState(store, { verification: null, codeResent: false, error: null });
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
        openAccess('/login');
      },
      /** Recovering the password, in place of the login form */
      openForgot(): void {
        openAccess('/login/forgot');
      },
      openRegister(): void {
        openAccess('/register');
      },
      /** Leaves the access screen for the page it was opened from, without an account */
      closeDialog(): void {
        patchState(store, { error: null, verification: null, codeResent: false });
        void leave();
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
