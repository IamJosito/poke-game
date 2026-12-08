import { Injectable, signal } from '@angular/core';

/** Which form of the dialog is open: logging in is optional, so it opens over any page */
export type AuthDialog = 'login' | 'register' | 'forgot';

/**
 * Whether the login dialog is open. It is apart from the auth store so the first page only
 * carries this, and the rest of the login waits for the dialog to open.
 */
@Injectable({ providedIn: 'root' })
export class AuthDialogService {
  readonly dialog = signal<AuthDialog | null>(null);

  open(form: AuthDialog): void {
    this.dialog.set(form);
  }

  close(): void {
    this.dialog.set(null);
  }
}
