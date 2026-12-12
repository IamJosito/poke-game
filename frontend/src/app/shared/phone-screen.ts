import { InjectionToken } from '@angular/core';

/**
 * Whether the screen is narrower than Tailwind's `md`, asked when it matters, so turning the
 * device needs no reload. Browser only.
 */
export const PHONE_SCREEN = new InjectionToken<() => boolean>('PHONE_SCREEN', {
  providedIn: 'root',
  factory: () => () => !!window.matchMedia?.('(max-width: 767.98px)').matches,
});
