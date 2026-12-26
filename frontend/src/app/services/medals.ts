import { InjectionToken, signal, Signal } from '@angular/core';

/** The medals of the gyms, one per group of leaders */
export const MEDAL_COUNT = 8;

/** How many gym medals the trainer has: none until the leaders can be fought */
export const MEDALS_WON = new InjectionToken<Signal<number>>('MEDALS_WON', {
  providedIn: 'root',
  factory: () => signal(0).asReadonly(),
});
