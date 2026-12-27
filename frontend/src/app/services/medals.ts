import { computed, inject, InjectionToken, Signal } from '@angular/core';
import { GymStore } from '../store/gym.store';

/** The medals of the gyms, one per group of leaders */
export const MEDAL_COUNT = 8;

/** How many gym medals the trainer has, as last told: who shows them asks `GymStore` to load them */
export const MEDALS_WON = new InjectionToken<Signal<number>>('MEDALS_WON', {
  providedIn: 'root',
  factory: () => {
    const { medals } = inject(GymStore);
    return computed(() => medals().length);
  },
});
