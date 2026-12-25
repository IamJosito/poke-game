import { Cue, Draw, OwnMove } from '../frame';
import { span } from '../maths';
import type { Material } from '../palettes';
import { K, ofPieces } from '../pieces';

/** A part of a move of several turns. The design gives the same seed to all of them */
export const part = (duration: number, sounds: Cue[], draw: Draw): OwnMove =>
  ofPieces(duration, 31, sounds, draw);

/** The first turn of a move that takes one to get ready: [more] is what only that move has */
export const charging = (p: Material, duration: number, sounds: Cue[], more: Draw): OwnMove =>
  part(duration, sounds, (t, ...scene) => {
    K.dk(0.4 * (1 - span(t, duration - 0.4, duration)) + 0.0001, 9);
    const u = span(t, 0.1, duration - 0.2);
    K.aura(p, { t0: 0.02, t1: 99, size: 5 + 6 * u, n: 22, h: 1.1 });
    K.gather(p, 0.05, 99, { R: 110 - 30 * u, n: 14 });
    K.rings(p, { t0: 0.15, n: 3, gap: 0.24, R0: 100, R1: 18 });
    more(t, ...scene);
  });

/** What it looks like until its second turn, over and over */
export const charged = (p: Material, more: Draw): OwnMove =>
  part(2, [], (t, ...scene) => {
    K.aura(p, { t0: -1, t1: 99, size: 11, n: 22, h: 1.1 });
    K.gather(p, -1, 99, { R: 80, n: 14 });
    more(t, ...scene);
  });

/** The second turn is the whole move from the second [from] on, so that it goes on where it was */
export const unleashed = (move: OwnMove, from: number, sounds: Cue[]): OwnMove => ({
  duration: +(move.duration - from).toFixed(2),
  sounds,
  draw(t, s, ...scene) {
    s.t = t + from;
    move.draw(t + from, s, ...scene);
    s.dim *= span(t, 0, 0.22);
  },
});

/** The turn after a move that leaves its user worn out */
export const resting = (p: Material): OwnMove =>
  part(1.4, [[0.1, 'moveFailed']], (t, s, A, _D, z) => {
    const k = K.env(0.05, 1.3);
    s.a.y += 6 * k;
    s.a.s *= 1 - 0.03 * Math.abs(Math.sin(t * 6)) * k;
    s.a.rot = -z * 0.07 * k;
    K.clouds(p, { w: [A.mx, A.my - 6], t0: 0.1, t1: 1.3, n: 4, W: 44, H: 24, r: 8 });
    for (let i = 0; i < 3; i++) {
      const u = (t - 0.2 - i * 0.3) / 0.5;
      if (u > 0 && u < 1)
        K.gl('gota', A.x - z * (34 + 14 * u), A.y - 44 + 34 * u * u, 6, 0, 'agua', 1 - u * 0.5);
    }
    K.tint('A', p, 0.28, 0.05, 1.35);
  });

/** What a move goes on doing to whoever it holds, at the end of each turn */
export const holding = (sounds: Cue[], draw: Draw): OwnMove =>
  part(1.1, sounds, (...scene) => {
    draw(...scene);
    K.blink(0.35, 0.85, 3);
  });
