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

/**
 * Stops every GSAP animation there is, but not the ones that start from now on, which go at normal
 * speed. The answer lets them go on from where they were.
 */
export function freezeAnimations(): () => void {
  const speed = gsap.globalTimeline.timeScale();
  const frozen = gsap.exportRoot({}, true).pause();
  playAt(1);
  return () => {
    playAt(speed);
    frozen.resume();
  };
}
