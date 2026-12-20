import { gsap } from 'gsap';

/**
 * Plays an animation at 60 frames a second of its own clock, not of the real one: a busy
 * machine draws fewer frames, and what happens every few frames might not happen at all
 */
export async function frameByFrame(animation: Promise<void>): Promise<void> {
  let done = false;
  let time = gsap.ticker.time;
  gsap.ticker.remove(gsap.updateRoot);
  try {
    const finished = animation.finally(() => (done = true));
    while (!done) {
      gsap.updateRoot((time += 1 / 60));
      await new Promise((resolve) => setTimeout(resolve));
    }
    await finished;
  } finally {
    gsap.ticker.add(gsap.updateRoot);
  }
}
