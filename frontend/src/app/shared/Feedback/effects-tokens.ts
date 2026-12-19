import { isPlatformBrowser } from '@angular/common';
import { inject, InjectionToken, PLATFORM_ID } from '@angular/core';
import confetti, { Options, Shape } from 'canvas-confetti';

export const CONFETTI = new InjectionToken('CONFETTI', {
  providedIn: 'root',
  factory: () => {
    const cannons = new Map<HTMLCanvasElement, ReturnType<typeof confetti.create>>();
    return {
      /** Over the whole page, or only inside a canvas */
      fire: (options: Options, canvas?: HTMLCanvasElement) => {
        if (!canvas) {
          void confetti(options);
          return;
        }
        const cannon = cannons.get(canvas) ?? confetti.create(canvas, { resize: true });
        cannons.set(canvas, cannon);
        void cannon(options);
      },
      clear: (canvas: HTMLCanvasElement) => {
        cannons.get(canvas)?.reset();
        cannons.delete(canvas);
      },
      textShape: (text: string, color: string): Shape =>
        confetti.shapeFromText({ text, color, scalar: 2 }),
    };
  },
});

/**
 * Buzzes the phone with a pattern of milliseconds. It does nothing on the server, nor where
 * the browser cannot vibrate, as on iOS Safari.
 */
export const VIBRATE = new InjectionToken<(pattern: readonly number[]) => void>('VIBRATE', {
  providedIn: 'root',
  factory: () => {
    const browser = isPlatformBrowser(inject(PLATFORM_ID));
    return (pattern) => {
      if (browser && pattern.length && typeof navigator.vibrate === 'function') {
        navigator.vibrate([...pattern]);
      }
    };
  },
});
