import { Injectable } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';

/** A page that may need to ask before it is left, like one with changes that are not saved */
export interface CanLeave {
  /** True to go on; false stays. The answer can wait for the player to choose */
  canLeave(): boolean | Promise<boolean>;
}

/**
 * The same question for what takes the player elsewhere without changing the route, like the
 * Box over the page or logging out
 */
@Injectable({ providedIn: 'root' })
export class PageLeaveService {
  private page: CanLeave | null = null;

  /** The page on screen asks to be consulted; the answer stops doing so */
  register(page: CanLeave): () => void {
    this.page = page;
    return () => {
      if (this.page === page) {
        this.page = null;
      }
    };
  }

  /** Runs `go` now, or once the page lets the player leave */
  leave(go: () => void): void {
    const answer = this.page?.canLeave() ?? true;
    if (answer === true) {
      go();
    } else if (answer !== false) {
      void answer.then((left) => left && go());
    }
  }
}

export const canLeaveGuard: CanDeactivateFn<CanLeave> = (page) => page.canLeave();
