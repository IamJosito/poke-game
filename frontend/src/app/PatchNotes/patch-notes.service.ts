import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { SessionStorageService } from '../services/session-storage.service';
import { APP_VERSION } from '../version';

/** Last version whose notes the user saw, one entry for each user of this browser */
export const PATCH_NOTES_SEEN_KEY = 'pokegame.patchNotesSeen';

/**
 * Opens and closes the patch notes. They open on their own once per user and version: after a
 * login, or when the app opens with the session still kept. From the bottom bar, whenever the user
 * wants.
 */
@Injectable({ providedIn: 'root' })
export class PatchNotesService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly session = inject(SessionStorageService);

  readonly open = signal(false);
  /** The notes opened because of an update, which they say, not because the user asked for them */
  readonly announced = signal(false);

  show(): void {
    this.announced.set(false);
    this.open.set(true);
  }

  /** Closing them counts as having read them, for the user who is logged in */
  close(): void {
    this.open.set(false);
    this.announced.set(false);
    const user = this.session.user();
    if (user) {
      this.markSeen(user.id);
    }
  }

  /** Called after a login: opens the notes when the user has not seen this version yet */
  announceIfNew(userId: number): void {
    if (this.seenVersion(userId) !== APP_VERSION) {
      this.announced.set(true);
      this.open.set(true);
    }
  }

  /** A new account has nothing to catch up on */
  markSeen(userId: number): void {
    if (this.isBrowser) {
      localStorage.setItem(this.key(userId), APP_VERSION);
    }
  }

  private seenVersion(userId: number): string | null {
    return this.isBrowser ? localStorage.getItem(this.key(userId)) : null;
  }

  private key(userId: number): string {
    return `${PATCH_NOTES_SEEN_KEY}.${userId}`;
  }
}
