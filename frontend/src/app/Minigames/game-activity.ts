import { Injectable, signal } from '@angular/core';

/**
 * Whether a minigame is being played right now, so nothing pops up over it. The wild encounter
 * says when a round starts and when it ends.
 */
@Injectable({ providedIn: 'root' })
export class GameActivity {
  private readonly inPlay = signal(false);

  /** A wild Pokémon is in front and has not been caught nor fled yet */
  readonly playing = this.inPlay.asReadonly();

  set(playing: boolean): void {
    this.inPlay.set(playing);
  }
}
