import { gsap } from 'gsap';

describe('frames of the test page', () => {
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  it('come one after another', async () => {
    const frame = vi.fn();
    requestAnimationFrame(frame);
    await wait(60);
    expect(frame).toHaveBeenCalledExactlyOnceWith(expect.any(Number));
  });

  it('call nobody once the page is gone, as when its tests are over', async () => {
    const frame = vi.fn();
    const page = globalThis as Partial<typeof globalThis>;
    const { requestAnimationFrame: request, cancelAnimationFrame: cancel } = globalThis;
    // GSAP keeps asking for frames, and cancels them by the global when it falls asleep
    gsap.ticker.wake();
    requestAnimationFrame(frame);
    delete page.requestAnimationFrame;
    delete page.cancelAnimationFrame;
    try {
      await wait(60);
      expect(frame).not.toHaveBeenCalled();
    } finally {
      Object.assign(globalThis, { requestAnimationFrame: request, cancelAnimationFrame: cancel });
      // Its frame was lost, so it has to ask for them again
      gsap.ticker.sleep();
      gsap.ticker.wake();
    }
  });
});
