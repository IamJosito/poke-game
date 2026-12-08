import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { CodeRequest, PendingOperation, ResendCodeRequest } from '../models/auth.model';
import { AUTH_URL } from './auth.service';

export const PASSWORD_URL = `${AUTH_URL}/password`;
export const EMAIL_URL = `${AUTH_URL}/email`;

/**
 * Recovering a forgotten password, and changing the password or the email of the account logged
 * in. Each code is only accepted by the step it was sent for.
 */
@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);

  /** Emails a code to recover the password, if the email has an account */
  forgotPassword(email: string, language: string): Observable<PendingOperation> {
    return this.http.post<PendingOperation>(`${PASSWORD_URL}/forgot`, { email, language });
  }

  resendRecovery(request: ResendCodeRequest): Observable<PendingOperation> {
    return this.http.post<PendingOperation>(`${PASSWORD_URL}/resend`, request);
  }

  verifyRecovery(request: CodeRequest): Observable<unknown> {
    return this.http.post(`${PASSWORD_URL}/verify`, request);
  }

  /** Once the code was verified. Logs the account out everywhere */
  resetPassword(operationToken: string, password: string): Observable<unknown> {
    return this.http.post(`${PASSWORD_URL}/reset`, { operationToken, password });
  }

  /** Logs the other devices out; this one stays logged in */
  changePassword(currentPassword: string, newPassword: string): Observable<unknown> {
    return this.http.post(`${PASSWORD_URL}/change`, { currentPassword, newPassword });
  }

  /** Emails a code to the current email, which must be the account's */
  startEmailChange(
    password: string,
    email: string,
    language: string,
  ): Observable<PendingOperation> {
    return this.http.post<PendingOperation>(`${EMAIL_URL}/change`, { password, email, language });
  }

  verifyCurrentEmail(request: CodeRequest): Observable<unknown> {
    return this.http.post(`${EMAIL_URL}/verify-current`, request);
  }

  /** Emails a code to the new email, or a notice if it already has an account */
  sendNewEmail(
    operationToken: string,
    email: string,
    language: string,
  ): Observable<PendingOperation> {
    return this.http.post<PendingOperation>(`${EMAIL_URL}/new`, {
      operationToken,
      email,
      language,
    });
  }

  /** Saves the new email. Logs the other devices out */
  verifyNewEmail(request: CodeRequest): Observable<unknown> {
    return this.http.post(`${EMAIL_URL}/verify-new`, request);
  }

  resendEmailCode(request: ResendCodeRequest): Observable<PendingOperation> {
    return this.http.post<PendingOperation>(`${EMAIL_URL}/resend`, request);
  }
}
