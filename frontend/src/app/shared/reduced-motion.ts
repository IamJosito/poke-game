import { inject, InjectionToken } from '@angular/core';
import { MotionStore } from '../store/motion.store';

/**
 * Whether nothing may move. Both of these are asked before every move, so a change of the
 * settings needs no reload
 */
export const NO_MOTION = new InjectionToken<() => boolean>('NO_MOTION', {
  providedIn: 'root',
  factory: () => {
    const motion = inject(MotionStore);
    return () => motion.level() === 'none';
  },
});

/** Whether the big moves stay out: confetti, flights and shakes. Also when nothing moves */
export const CALM_MOTION = new InjectionToken<() => boolean>('CALM_MOTION', {
  providedIn: 'root',
  factory: () => {
    const still = inject(NO_MOTION);
    const motion = inject(MotionStore);
    return () => still() || motion.level() !== 'all';
  },
});
