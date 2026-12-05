import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { BALLS, DEFAULT_BALL } from './balls/ball-catalog';
import { BallDefinition } from './balls/ball.model';

export const LAST_BALL_KEY = 'pokegame.lastBall';

/**
 * The Poké Balls of the trainer. Until there is a shop and a way to earn money, everybody
 * has all of them; the rest of the app only offers the ones listed here.
 */
@Injectable({ providedIn: 'root' })
export class BallInventoryService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly balls = signal<readonly BallDefinition[]>(BALLS).asReadonly();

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
    return this.balls().find((ball) => ball.name === name) ?? DEFAULT_BALL;
  }
}
