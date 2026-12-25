import type { Cue, Draw, OwnMove } from '../frame';
import { span } from '../maths';
import type { Material } from '../palettes';
import { K, ofPieces } from '../pieces';

/** The first turn of a move that is prepared: it gathers [p] until the next one */
export const charging = (duration: number, p: Material, sounds: Cue[], more?: Draw): OwnMove =>
  ofPieces(duration, 31, sounds, (t, ...rest) => {
    K.dk(0.4 * (1 - span(t, duration - 0.4, duration)) + 0.0001, 9);
    const u = span(t, 0.1, duration - 0.2);
    K.aura(p, { t0: 0.02, t1: 99, size: 5 + 6 * u, n: 22, h: 1.1 });
    K.gather(p, 0.05, 99, { R: 110 - 30 * u, n: 14 });
    K.rings(p, { t0: 0.15, n: 3, gap: 0.24, R0: 100, R1: 18 });
    more?.(t, ...rest);
  });

/** What is seen of it between both turns, over and over */
export const holding = (p: Material, more?: Draw): OwnMove =>
  ofPieces(2, 31, [], (...now) => {
    K.aura(p, { t0: -1, t1: 99, size: 11, n: 22, h: 1.1 });
    K.gather(p, -1, 99, { R: 80, n: 14 });
    more?.(...now);
  });

/** The second turn: the whole animation from the second [from] on */
export const secondTurn = (whole: OwnMove, from: number, sounds: Cue[]): OwnMove => ({
  duration: Number((whole.duration - from).toFixed(2)),
  sounds,
  draw(t, s, ...rest) {
    s.t = t + from;
    whole.draw(t + from, s, ...rest);
    s.dim *= span(t, 0, 0.22);
  },
});

/** The turn it loses to rest after one of the strongest moves */
export const resting = (p: Material, sounds: Cue[]): OwnMove =>
  ofPieces(1.4, 31, sounds, (t, s, A, _D, z) => {
    const e = K.env(0.05, 1.3);
    s.a.y += 6 * e;
    s.a.s *= 1 - 0.03 * Math.abs(Math.sin(t * 6)) * e;
    s.a.rot = -z * 0.07 * e;
    K.clouds(p, { w: [A.mx, A.my - 6], t0: 0.1, t1: 1.3, n: 4, W: 44, H: 24, r: 8 });
    for (let i = 0; i < 3; i++) {
      const u = (t - 0.2 - i * 0.3) / 0.5;
      if (u > 0 && u < 1)
        K.gl('gota', A.x - z * (34 + 14 * u), A.y - 44 + 34 * u * u, 6, 0, 'agua', 1 - u * 0.5);
    }
    K.tint('A', p, 0.28, 0.05, 1.35);
  });
