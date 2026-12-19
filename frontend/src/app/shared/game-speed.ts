import { gsap } from 'gsap';

/**
 * Runs every GSAP animation faster from now on. Scaling the global timeline alone would move its
 * clock, ending or stalling what is being played, so where it was is kept.
 */
export function playAt(speed: number): void {
  const root = gsap.globalTimeline;
  const at = root.time();
  root.timeScale(speed);
  root.startTime(gsap.ticker.time - at / speed);
}
