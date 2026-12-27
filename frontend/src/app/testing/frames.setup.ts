const FRAME = 1000 / 60;

/** Told apart as the setup runs before each file, but the page is one for all those of a worker */
const steady = Symbol.for('pokegame.steadyFrames');

/**
 * The frames of the test page depend on `setInterval`: when a test fakes it while GSAP is asking for
 * them, no other one ever comes, neither for that file nor for the next ones of its worker. These go
 * by the real clock, kept before anybody fakes it. Tests may still fake `requestAnimationFrame`.
 */
if (!(steady in window)) {
  const { setTimeout, clearTimeout, performance } = globalThis;
  const now = performance.now.bind(performance);
  // The real clock goes on when the page is taken away after its tests, and whoever asked for the
  // pending frame, like GSAP, would look for what is no longer there
  const stillThere = () => 'cancelAnimationFrame' in globalThis;
  Object.assign(window, {
    [steady]: true,
    requestAnimationFrame: (callback: FrameRequestCallback) =>
      Number(setTimeout(() => stillThere() && callback(now()), FRAME)),
    cancelAnimationFrame: (frame: number) => clearTimeout(frame),
  });
}
