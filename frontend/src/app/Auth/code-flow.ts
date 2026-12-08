import { inject, signal } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { TranslationKey } from '../i18n/translations';
import { PendingOperation, ResendCodeRequest } from '../models/auth.model';
import { LanguageService } from '../services/language.service';
import { authErrorKey, retryAfterSeconds } from '../store/auth-errors';

const FAILED = Symbol('failed');

/**
 * The state of a form that emails codes: what is being sent, the error to show and the code
 * awaited. Recovering the password and changing the email each keep one. Created in an
 * injection context.
 */
export class CodeFlow {
  readonly pending = signal(false);
  readonly error = signal<TranslationKey | null>(null);
  /** Names the operation in the API once a code was asked for */
  readonly token = signal<string | null>(null);
  /** Where the last code went */
  readonly email = signal('');
  /** When another code can be asked for, in milliseconds since the epoch */
  readonly resendAt = signal(0);
  /** Whether the code on screen is a new one, to say so */
  readonly resent = signal(false);

  private readonly language = inject(LanguageService);

  /** The language of the app, for the emails */
  lang(): string {
    return this.language.language();
  }

  /** Sends `request`; on failure shows why and returns `null` */
  async run<T>(request: Observable<T>): Promise<T | null> {
    const result = await this.attempt(request);
    return result === FAILED ? null : result;
  }

  /** Like `run`, for the requests that answer nothing: whether it worked */
  async ok(request: Observable<unknown>): Promise<boolean> {
    return (await this.attempt(request)) !== FAILED;
  }

  private async attempt<T>(request: Observable<T>): Promise<T | null | typeof FAILED> {
    this.pending.set(true);
    this.error.set(null);
    try {
      return await firstValueFrom(request, { defaultValue: null });
    } catch (error) {
      this.error.set(authErrorKey(error));
      return FAILED;
    } finally {
      this.pending.set(false);
    }
  }

  /** A code is on its way to `email` */
  codeSent(email: string, pending: PendingOperation, resent = false): void {
    this.token.set(pending.operationToken);
    this.email.set(email);
    this.resent.set(resent);
    this.resendAt.set(Date.now() + pending.resendAfterSeconds * 1000);
  }

  /** Another code to the same email; the countdown follows what the API asks for */
  async resend(send: (request: ResendCodeRequest) => Observable<PendingOperation>): Promise<void> {
    const operationToken = this.token();
    if (!operationToken) {
      return;
    }
    this.pending.set(true);
    this.error.set(null);
    try {
      const pending = await firstValueFrom(
        send({ operationToken, email: this.email(), language: this.lang() }),
      );
      this.codeSent(this.email(), pending, true);
    } catch (error) {
      this.error.set(authErrorKey(error));
      this.resent.set(false);
      const wait = retryAfterSeconds(error);
      if (wait !== null) {
        this.resendAt.set(Date.now() + wait * 1000);
      }
    } finally {
      this.pending.set(false);
    }
  }

  /** Back to the start */
  reset(): void {
    this.token.set(null);
    this.error.set(null);
    this.resent.set(false);
  }
}
