import { InjectionToken } from '@angular/core';

/** Asked before every move, so changing the system setting needs no reload. Browser only. */
export const REDUCED_MOTION = new InjectionToken<() => boolean>('REDUCED_MOTION', {
  providedIn: 'root',
  factory: () => () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
});
