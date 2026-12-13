import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { computed, DestroyRef, effect, inject, PLATFORM_ID } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';

export const MOTION_SETTINGS_KEY = 'pokegame.motion';

export const MOTION_LEVELS = ['all', 'reduced', 'none'] as const;
/** `reduced` drops confetti, flights, shakes and decoration; `none` stops everything */
export type MotionLevel = (typeof MOTION_LEVELS)[number];

const SYSTEM_QUERY = '(prefers-reduced-motion: reduce)';

type MotionState = {
  /** The level picked in the settings; until then the system decides */
  chosen: MotionLevel | null;
  systemReduces: boolean;
};

const initialState: MotionState = { chosen: null, systemReduces: false };

/**
 * How much the app moves, saved in this browser. The level is also set on the page as
 * `data-motion`, which the styles follow.
 */
export const MotionStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(({ chosen, systemReduces }) => ({
    level: computed<MotionLevel>(() => chosen() ?? (systemReduces() ? 'none' : 'all')),
    /**
     * `media` of the `source` that swaps a moving picture for a still one. Without a choice it
     * asks the system, which also works on the prerendered page
     */
    stillMedia: computed(() => {
      const level = chosen();
      return level === null ? SYSTEM_QUERY : level === 'none' ? 'all' : 'not all';
    }),
  })),
  withMethods((store) => {
    const browser = isPlatformBrowser(inject(PLATFORM_ID));
    return {
      choose(level: MotionLevel): void {
        patchState(store, { chosen: level });
        if (browser) {
          localStorage.setItem(MOTION_SETTINGS_KEY, level);
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      if (!isPlatformBrowser(inject(PLATFORM_ID))) {
        return;
      }
      const stored = localStorage.getItem(MOTION_SETTINGS_KEY);
      const system = window.matchMedia?.(SYSTEM_QUERY);
      patchState(store, {
        chosen: MOTION_LEVELS.find((level) => level === stored) ?? null,
        systemReduces: !!system?.matches,
      });

      const changed = () => patchState(store, { systemReduces: !!system?.matches });
      system?.addEventListener?.('change', changed);
      inject(DestroyRef).onDestroy(() => system?.removeEventListener?.('change', changed));

      const root = inject(DOCUMENT).documentElement;
      effect(() => root.setAttribute('data-motion', store.level()));
    },
  }),
);
