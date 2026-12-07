import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { effect, inject, Injectable, PLATFORM_ID, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SessionStorageService } from '../../../services/session-storage.service';
import { BallAnimation } from '../balls/ball.model';
import { ballEffects, DEFAULT_EFFECTS, effectKey, KNOWN_EFFECTS } from './ball-effects';

export const SEEN_EFFECTS_KEY = 'pokegame.seenEffects';
export const EFFECTS_URL = '/api/effects';

type SeenEffects = { effects: string[] };

/**
 * The throw effects the trainer has come across, which the effect guide keeps showing even once
 * the balls that have them are spent. The ones of the default throw are always there; the shop
 * will add those it sells. With an account the server keeps them, so they follow the trainer to
 * any device; this browser keeps a copy, which is also where a visitor's live until they log in.
 */
@Injectable({ providedIn: 'root' })
export class SeenEffectsService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionStorageService);

  private readonly keys = signal<ReadonlySet<string>>(this.read());
  /** Keys of the effects seen, as `effectKey` writes them */
  readonly seen = this.keys.asReadonly();

  constructor() {
    let hadSession = false;
    // Each account brings its own; logging out leaves the next visitor with none of them
    effect(() => {
      const token = this.session.token();
      untracked(() => {
        if (token) {
          void this.sync(token);
        } else if (hadSession) {
          this.keep(new Set(DEFAULT_EFFECTS));
        }
        hadSession = !!token;
      });
    });
  }

  /** Remembers every effect of these animations, also after reloading the page */
  see(animations: readonly BallAnimation[]): void {
    const added = animations
      .flatMap((animation) => ballEffects(animation).map(effectKey))
      .filter((key) => !this.keys().has(key));
    if (!added.length) {
      return;
    }
    this.keep(new Set([...this.keys(), ...added]));
    const token = this.session.token();
    if (token) {
      // If it cannot be told now, the next sync tells it: the copy here keeps it
      void this.send(token, added).catch(() => undefined);
    }
  }

  /** Joins the effects of the account with those of this browser, and tells it the new ones */
  private async sync(token: string): Promise<void> {
    if (!this.isBrowser) {
      return;
    }
    try {
      const { effects } = await firstValueFrom(this.http.get<SeenEffects>(EFFECTS_URL));
      const stored = new Set(effects);
      const missing = [...this.keys()].filter((key) => !stored.has(key));
      const all = missing.length ? await this.send(token, missing) : effects;
      if (this.session.token() === token) {
        this.keep(new Set([...this.keys(), ...all]));
      }
    } catch {
      // Offline: the copy of this browser is shown, and the next login tries again
    }
  }

  private async send(token: string, effects: string[]): Promise<string[]> {
    const answer = await firstValueFrom(this.http.post<SeenEffects>(EFFECTS_URL, { effects }));
    return this.session.token() === token ? answer.effects : [];
  }

  private keep(keys: ReadonlySet<string>): void {
    this.keys.set(keys);
    if (this.isBrowser) {
      localStorage.setItem(SEEN_EFFECTS_KEY, JSON.stringify([...keys]));
    }
  }

  private read(): ReadonlySet<string> {
    const keys = new Set(DEFAULT_EFFECTS);
    if (!this.isBrowser) {
      return keys;
    }
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(SEEN_EFFECTS_KEY) ?? '[]');
      if (Array.isArray(stored)) {
        // Only those that exist, so the server never turns the list down
        stored.filter((key) => KNOWN_EFFECTS.has(key)).forEach((key) => keys.add(key));
      }
    } catch {
      // A broken value is forgotten: the effects are seen again
    }
    return keys;
  }
}
