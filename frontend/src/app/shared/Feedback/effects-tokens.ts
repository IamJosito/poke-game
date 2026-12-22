import { isPlatformBrowser } from '@angular/common';
import { inject, InjectionToken, PLATFORM_ID } from '@angular/core';
import confetti, { Options, Shape } from 'canvas-confetti';
import { pageZoom } from '../page-zoom';

/**
 * The confetti of the page is drawn on a canvas as big as the window that the zoom enlarges, so
 * everything looks as big as the page but the origins land too far from the corner.
 */
export function pageConfetti(options: Options, zoom = pageZoom()): Options {
  const { x = 0.5, y = 0.5 } = options.origin ?? {};
  return { ...options, origin: { x: x / zoom, y: y / zoom } };
}

/**
 * The canvas of a scene has the pixels of the window, so the origins are right but the particles
 * have to grow with the zoom, and to move as much faster.
 */
export function canvasConfetti(options: Options, zoom = pageZoom()): Options {
  const { scalar = 1, startVelocity = 45, gravity = 1, drift = 0 } = options;
  return {
    ...options,
    scalar: scalar * zoom,
    startVelocity: startVelocity * zoom,
    gravity: gravity * zoom,
    drift: drift * zoom,
  };
}

export const CONFETTI = new InjectionToken('CONFETTI', {
  providedIn: 'root',
  factory: () => {
    const cannons = new Map<HTMLCanvasElement, ReturnType<typeof confetti.create>>();
    return {
      /** Over the whole page, or only inside a canvas */
      fire: (options: Options, canvas?: HTMLCanvasElement) => {
        if (!canvas) {
          void confetti(pageConfetti(options));
          return;
        }
        const cannon = cannons.get(canvas) ?? confetti.create(canvas, { resize: true });
        cannons.set(canvas, cannon);
        void cannon(canvasConfetti(options));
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
