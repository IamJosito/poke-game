import { gsap } from 'gsap';

/**
 * Speeds GSAP up for every test that follows. Changing the scale of the global timeline moves
 * its clock at the next frame, maybe backwards, and an animation created before that frame
 * would wait for the clock to catch up: as long as the tests had been running. So the clock is
 * moved right away.
 */
export function setGameSpeed(scale: number): void {
  gsap.globalTimeline.timeScale(scale);
  gsap.updateRoot(gsap.ticker.time);
}
