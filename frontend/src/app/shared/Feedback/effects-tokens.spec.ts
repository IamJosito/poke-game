import { canvasConfetti, pageConfetti } from './effects-tokens';

describe('confetti on a zoomed page', () => {
  it('leaves everything in its place without zoom', () => {
    const shot = { origin: { x: 0.5, y: 0.25 }, particleCount: 10 };

    expect(pageConfetti(shot)).toEqual(shot);
    expect(canvasConfetti({ ...shot, startVelocity: 20 })).toMatchObject({
      origin: shot.origin,
      startVelocity: 20,
      scalar: 1,
    });
  });

  it('brings the origins back to the window over the page', () => {
    expect(pageConfetti({ origin: { x: 0.8, y: 0.4 }, spread: 60 }, 1.6)).toEqual({
      origin: { x: 0.5, y: 0.25 },
      spread: 60,
    });
    expect(pageConfetti({}, 2).origin).toEqual({ x: 0.25, y: 0.25 });
  });

  it('makes the particles of a canvas as big and fast as the page', () => {
    expect(canvasConfetti({ origin: { x: 0.5, y: 0.5 }, startVelocity: 20 }, 1.5)).toEqual({
      origin: { x: 0.5, y: 0.5 },
      startVelocity: 30,
      scalar: 1.5,
      gravity: 1.5,
      drift: 0,
    });
  });
});
