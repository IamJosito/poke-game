import { CanDeactivateFn } from '@angular/router';

/** A page that may need to ask before it is left, like one with changes that are not saved */
export interface CanLeave {
  /** True to go on; false stays. The answer can wait for the player to choose */
  canLeave(): boolean | Promise<boolean>;
}

export const canLeaveGuard: CanDeactivateFn<CanLeave> = (page) => page.canLeave();
