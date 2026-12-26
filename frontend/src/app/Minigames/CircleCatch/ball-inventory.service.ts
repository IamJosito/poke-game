import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { InventoryStore } from '../../store/inventory.store';
import { BALLS, DEFAULT_BALL, SURE_BALL } from './balls/ball-catalog';
import { BallDefinition } from './balls/ball.model';

export const LAST_BALL_KEY = 'pokegame.lastBall';

/**
 * The Poké Balls of the trainer, as the minigame shows them. They all catch the same but the
 * Master Ball, which always does; how many of each there are is kept by the server, in the inventory.
 */
@Injectable({ providedIn: 'root' })
export class BallInventoryService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly store = inject(InventoryStore);

  /** The balls the trainer has, in the order of the catalog */
  readonly owned = computed((): readonly BallDefinition[] => {
    const balls = this.store.balls();
    return BALLS.filter(({ name }) => (balls.get(name) ?? 0) > 0);
  });

  /**
   * In the arcade nothing is spent: the basic ball and every ball the trainer has. Not the Master
   * Ball, as one that never runs out would catch, and pay, without end
   */
  readonly free = computed((): readonly BallDefinition[] => [
    DEFAULT_BALL,
    ...this.owned().filter((ball) => ball !== DEFAULT_BALL && ball !== SURE_BALL),
  ]);

  readonly counts = this.store.balls;

  private readonly last = signal(this.read());
  /** Ready in the hand at the next encounter, also after reloading the page */
  readonly lastThrown = this.last.asReadonly();

  remember(ball: BallDefinition): void {
    this.last.set(ball);
    if (this.isBrowser) {
      localStorage.setItem(LAST_BALL_KEY, ball.name);
    }
  }

  private read(): BallDefinition {
    const name = this.isBrowser ? localStorage.getItem(LAST_BALL_KEY) : null;
    return BALLS.find((ball) => ball.name === name) ?? DEFAULT_BALL;
  }
}
