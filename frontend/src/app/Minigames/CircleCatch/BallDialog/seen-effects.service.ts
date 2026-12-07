import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { BallAnimation } from '../balls/ball.model';
import { ballEffects, DEFAULT_EFFECTS, effectKey } from './ball-effects';

export const SEEN_EFFECTS_KEY = 'pokegame.seenEffects';

/**
 * The throw effects the trainer has come across, which the effect guide keeps showing even once
 * the balls that have them are spent. The ones of the default throw are always there; the shop
 * will add those it sells.
 */
@Injectable({ providedIn: 'root' })
export class SeenEffectsService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly keys = signal<ReadonlySet<string>>(this.read());
  /** Keys of the effects seen, as `effectKey` writes them */
  readonly seen = this.keys.asReadonly();

  /** Remembers every effect of these animations, also after reloading the page */
  see(animations: readonly BallAnimation[]): void {
    const keys = new Set(this.keys());
    for (const animation of animations) {
      for (const effect of ballEffects(animation)) {
        keys.add(effectKey(effect));
      }
    }
    if (keys.size === this.keys().size) {
      return;
    }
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
        stored.filter((key) => typeof key === 'string').forEach((key) => keys.add(key));
      }
    } catch {
      // A broken value is forgotten: the effects are seen again
    }
    return keys;
  }
}
