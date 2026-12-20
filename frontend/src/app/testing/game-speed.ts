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

/**
 * Waits for work that ends with an animation, moving every one to its end by hand: GSAP's clock
 * is shared by the specs of a worker and may not be ticking.
 */
export async function finishAnimations<T>(work: Promise<T>): Promise<T> {
  let settled = false;
  const done = work.finally(() => (settled = true));
  while (!settled) {
    gsap.globalTimeline
      .getChildren(false, true, true)
      .forEach((animation) => animation.progress(1));
    await new Promise((next) => setTimeout(next));
  }
  return done;
}
