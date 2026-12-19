/** The curves of Showdown's `$.easing`, as GSAP eases */
export type Ease = string | ((progress: number) => number);

export const ballisticUp = (x: number): number => -3 * x * x + 4 * x;
export const ballisticDown = (x: number): number => 1 - ballisticUp(1 - x);
export const quadUp = (x: number): number => 1 - (1 - x) * (1 - x);
export const quadDown = (x: number): number => x * x;
/** jQuery's `swing` */
export const SWING = 'sine.inOut';
export const LINEAR = 'none';

export interface Curves {
  /** Sideways and size */
  main: Ease;
  /** Height, which the thrown ones bend on their own */
  top: Ease;
}

/**
 * The curves of a transition of Showdown. `rises` says whether the move ends higher than it
 * starts, and `ahead` whether it ends beyond the player's line (`z > 0`).
 */
export function curves(transition: string | undefined, rises: boolean, ahead: boolean): Curves {
  switch (transition) {
    case 'ballistic':
      return { main: LINEAR, top: rises ? ballisticUp : ballisticDown };
    case 'ballisticUnder':
      return { main: LINEAR, top: rises ? ballisticDown : ballisticUp };
    case 'ballistic2':
      return { main: LINEAR, top: rises ? quadUp : quadDown };
    case 'ballistic2Back':
      return { main: LINEAR, top: ahead ? quadUp : quadDown };
    case 'ballistic2Under':
      return { main: LINEAR, top: rises ? quadDown : quadUp };
    case 'swing':
      return { main: SWING, top: SWING };
    case 'accel':
      return { main: quadDown, top: quadDown };
    case 'decel':
      return { main: quadUp, top: quadUp };
    default:
      return { main: LINEAR, top: LINEAR };
  }
}
