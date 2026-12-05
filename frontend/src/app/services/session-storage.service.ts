import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { Session } from '../models/auth.model';

export const SESSION_STORAGE_KEY = 'pokegame.session';

/**
 * Keeps the session in localStorage so it survives reloads. On the server there is no
 * localStorage, so nobody is logged in there.
 */
@Injectable({ providedIn: 'root' })
export class SessionStorageService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly session = signal<Session | null>(this.read());

  readonly token = computed(() => this.session()?.token ?? null);
  readonly user = computed(() => this.session()?.user ?? null);

  save(session: Session): void {
    this.session.set(session);
    if (this.isBrowser) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  }

  clear(): void {
    this.session.set(null);
    if (this.isBrowser) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  }

  private read(): Session | null {
    if (!this.isBrowser) {
      return null;
    }
    try {
      const session = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) ?? 'null');
      return typeof session?.token === 'string' && typeof session?.user?.username === 'string'
        ? session
        : null;
    } catch {
      return null;
    }
  }
}
