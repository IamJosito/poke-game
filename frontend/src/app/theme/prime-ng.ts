import { Injector } from '@angular/core';
import { PrimeNG } from 'primeng/config';
import { PokeGamePreset } from './preset';

/** Settings of PrimeNG: the Aura colors of the game, under the utilities of Tailwind */
export const PRIME_NG_SETTINGS = {
  theme: {
    preset: PokeGamePreset,
    options: {
      darkModeSelector: 'none',
      cssLayer: {
        name: 'primeng',
        order: 'tailwind-base, primeng, tailwind-utilities',
      },
    },
  },
};

/** Gives PrimeNG its theme, which then styles every component on the page */
export function applyTheme(injector: Injector): void {
  injector.get(PrimeNG).setConfig(PRIME_NG_SETTINGS);
}
