import { computed, effect, inject, Injectable, Injector, untracked } from '@angular/core';
import { CaptureStore } from '../store/capture.store';
import { SessionStorageService } from './session-storage.service';

/**
 * Provisional, until every account chooses a starter: battles need a team, so an account with no
 * Pokémon at all catches its first one with the minigames, like a visitor. When the starters come,
 * remove this service with what uses it: `visitorCaptureGuard` goes back to asking only for a
 * session, `MinigamesComponent` loses its way out and `BattlesComponent` its `battles.wildFirst`.
 */
@Injectable({ providedIn: 'root' })
export class FirstPokemonService {
  private readonly captures = inject(CaptureStore);
  private readonly session = inject(SessionStorageService);
  private readonly injector = inject(Injector);

  /**
   * Whether the account has no Pokémon, in the team or in the Boxes: null until its copies are
   * known, and false for a visitor or when they could not be loaded
   */
  readonly missing = computed((): boolean | null => {
    if (!this.session.token() || this.captures.copiesError()) {
      return false;
    }
    return this.captures.copiesLoaded() ? this.captures.copies().length === 0 : null;
  });

  /** Asks for the copies, once more if the session changes; must be read in an effect */
  request(): void {
    if (this.session.token() && !this.captures.copiesRequested()) {
      untracked(() => this.captures.loadCopies());
    }
  }

  /** The answer of `missing`, once it is known */
  whenKnown(): Promise<boolean> {
    return new Promise((resolve) => {
      const watch = effect(
        () => {
          this.request();
          const missing = this.missing();
          if (missing !== null) {
            watch.destroy();
            resolve(missing);
          }
        },
        { injector: this.injector },
      );
    });
  }
}
