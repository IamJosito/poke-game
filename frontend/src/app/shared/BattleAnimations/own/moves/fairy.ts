import { OwnMove } from '../frame';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';

export default {
  'baby-doll-eyes': ofPieces(1.7, 434, [[0.1, 'typeFairy']], () => {
    K.dk(0.1);
    K.size('A', 1.06, 0.1, 1);
    for (const k of [-1, 1])
      K.icon('ojo', 'aural', 0.1, 0.95, { w: 'A', r: 17, dx: k * 22, dy: -80 });
    K.icon('brillo', 'luz', 0.35, 0.9, { w: 'A', r: 9, dx: 32, dy: -90 });
    K.waves('hada', { t0: 0.4, n: 3, k: 'corazon', r0: 5, r1: 14, gap: 0.16, wob: 10 });
    K.icon('flecha', 'hada', 1, 1.6, { q: Math.PI, r: 13, dy: -54 });
    K.tint('D', 'hada', 0.35, 0.9, 1.6);
  }),
  charm: ofPieces(
    1.8,
    292,
    [
      [0.1, 'typeFairy'],
      [0.67, 'volley'],
      [0.83, 'volley'],
      [0.99, 'volley'],
    ],
    () => {
      K.dk(0.1);
      K.lean(0.1, 0.5, 0.2);
      K.lean(0.5, 0.9, -0.2);
      K.shots('corazon', 'hada', {
        n: 9,
        t0: 0.12,
        gap: 0.08,
        fl: 0.55,
        r: 12,
        arc: 46,
        spr: 80,
        face: 0,
        pop: 0.5,
      });
      K.orbit('corazon', 'rosa', { w: 'D', n: 5, R: 54, r: 9, t0: 0.8, t1: 1.7, rise: 1 });
      K.tint('D', 'hada', 0.4, 0.8, 1.7);
    },
  ),
  'dazzling-gleam': ofPieces(
    1.9,
    708,
    [
      [0.05, 'typeFairy'],
      [0.68, 'impact'],
    ],
    (t, _s, A) => {
      K.dk(0.5);
      K.gather('hada', 0.05, 0.5, { R: 100, n: 24, k: 'brillo', r: 7 });
      const u = span(t, 0.55, 1.15);
      if (u > 0 && u < 1)
        for (let i = 0; i < 18; i++) {
          const q = (i / 18) * TAU + 0.1;
          K.ln(
            [
              [A.x + Math.cos(q) * 40 * u, A.y + Math.sin(q) * 40 * u],
              [A.x + Math.cos(q) * 420 * out(u), A.y + Math.sin(q) * 420 * out(u)],
            ],
            (i % 2 ? 7 : 4) * (1 - u),
            (['hada', 'oro', 'aural'] as const)[i % 3],
          );
        }
      K.flash(0.55, 0.7);
      K.hit(0.68, 'hada', { R: 110, n: 14, sp: 34, star: 56, ring: 110, shake: 5 });
      K.rise('brillo', 'rosa', { w: 'D', n: 16, t0: 0.75, r: 9, W: 130 });
    },
  ),
  'disarming-voice': ofPieces(
    1.7,
    876,
    [
      [0.1, 'typeFairy'],
      [0.64, 'volley'],
      [0.86, 'volley'],
      [1.08, 'volley'],
    ],
    () => {
      K.dk(0.2);
      K.waves('hada', { t0: 0.1, n: 6, gap: 0.12, len: 0.5, r1: 46 });
      K.shots('nota', 'rosa', {
        n: 6,
        t0: 0.14,
        gap: 0.11,
        fl: 0.5,
        r: 11,
        arc: 30,
        spr: 70,
        face: 0,
        pop: 0.5,
      });
      K.icon('corazon', 'hada', 0.8, 1.5, { r: 20, mode: 'beat' });
    },
  ),
  moonblast: ofPieces(
    2.4,
    827,
    [
      [0.1, 'typeFairy'],
      [1.28, 'explosion'],
    ],
    (t, s, A) => {
      K.dk(0.8);
      const e = K.env(0.08, 2, 0.4, 0.3),
        X = s.w / 2,
        Y = (50 * s.h) / 238;
      K.gl('bola', X, Y, 34 * e, 0, 'luz', 1, 1);
      for (const [x, y, r0] of [
        [-9, -8, 6],
        [10, 5, 8],
        [-6, 12, 4],
      ])
        K.gl('bola', X + x, Y + y, r0 * e, 0, 'arena', 0.5, 1);
      K.lz([X, Y], 'luz', 150, e * 0.7);
      for (let i = 0; i < 16; i++) {
        const u = (t - 0.3 - i * 0.035) / 0.45;
        if (u > 0 && u < 1)
          K.F(mix(X, A.mx, u), mix(Y, A.my, u), 8 * Math.sin(Math.PI * u), 0.1, 'rosa');
      }
      K.ball('hada', 0.95, 1.28, { r: 30, grow: 0.55, e: inn, tail: 9 });
      K.hit(1.28, 'hada', {
        len: 0.55,
        R: 150,
        n: 40,
        size: 17,
        star: 76,
        ring: 140,
        sp: 40,
        shake: 9,
        flash: 0.55,
      });
      K.rise('brillo', 'luz', { w: 'D', n: 14, t0: 1.35, r: 8, W: 140 });
    },
  ),
  moonlight: ofPieces(
    2.1,
    964,
    [
      [0.1, 'typeFairy'],
      [1, 'healing'],
    ],
    (t, _s, A) => {
      K.dk(0.75);
      const e = K.env(0.08, 1.95, 0.4, 0.3);
      K.gl('luna', A.x + 6, 26, 24 * e, 0, 'oro', 1, 1);
      for (let i = 0; i < 5; i++)
        K.ln(
          [
            [A.x + (i - 2) * 9, 48],
            [A.x + (i - 2) * 26, A.foot],
          ],
          7,
          'aural',
          e * (0.22 + 0.12 * Math.sin(t * 3 + i)),
          1,
        );
      K.lz('A', 'aural', 120, e * 0.8);
      K.rain('brillo', 'luz', {
        w: 'A',
        n: 20,
        t0: 0.3,
        t1: 1.2,
        r: 6,
        fl: 0.9,
        slant: 0,
        pop: 0,
        W: 110,
      });
      K.heal(1, 2.05);
    },
  ),
  'play-rough': ofPieces(
    2,
    1132,
    [
      [0.1, 'typeFairy'],
      [0.42, 'volley'],
      [0.62, 'volley'],
      [0.82, 'volley'],
      [1.02, 'volley'],
      [1.22, 'volley'],
      [1.34, 'heavyBlow'],
    ],
    (t, s, _A, D) => {
      K.dk(0.2);
      K.run(0.1, 0.34, 1.45, 1.8, { gap: 30 });
      const e = K.env(0.38, 1.35, 0.08, 0.1);
      K.clouds('luz', { t0: 0.34, t1: 1.45, n: 14, W: 150, H: 70, r: 18 });
      s.a.x += Math.sin(t * 30) * 18 * e;
      s.a.y += Math.cos(t * 26) * 14 * e;
      s.a.rot += Math.sin(t * 17) * 0.5 * e;
      s.d.rot = Math.sin(t * 21) * 0.4 * e;
      for (let i = 0; i < 9; i++) {
        const T = 0.42 + i * 0.1,
          u = span(t, T, T + 0.3);
        if (u > 0 && u < 1)
          K.gl(
            (['estrella', 'corazon', 'puno'] as const)[i % 3],
            D.x + (rnd(i) - 0.5) * 60 + (rnd(i + 3) - 0.5) * 150 * u,
            D.y + (rnd(i + 5) - 0.5) * 50 - 70 * u,
            13,
            i % 3 ? 0 : u * 7,
            (['oro', 'hada', 'rosa'] as const)[i % 3],
            1 - u * 0.5,
          );
        K.hit(T, 'hada', {
          n: 0,
          star: 22,
          ring: 0,
          sp: 5,
          push: 4,
          shake: 3,
          w: [D.x + (rnd(i) - 0.5) * 60, D.y + (rnd(i + 5) - 0.5) * 50],
          len: 0.2,
        });
      }
      K.hit(1.34, 'hada', { R: 110, n: 20, star: 60, ring: 90, shake: 8, push: 16 });
    },
  ),
  'sweet-kiss': ofPieces(
    1.7,
    1269,
    [
      [0.1, 'typeFairy'],
      [0.68, 'volley'],
    ],
    () => {
      K.dk(0.1);
      K.lean(0.05, 0.35, 0.2);
      K.shots('labios', 'hada', {
        n: 1,
        t0: 0.18,
        fl: 0.5,
        r: 17,
        arc: 40,
        spr: 0,
        face: 0,
        pop: 0,
        e: soft,
      });
      K.hit(0.68, 'hada', { n: 0, star: 0, ring: 50, push: 0, sp: 10, shake: 0 });
      K.icon('labios', 'rojo', 0.68, 1.2, { r: 14, dx: -8, dy: -8 });
      K.orbit('corazon', 'rosa', { w: 'D', n: 4, R: 46, dy: -40, r: 9, t0: 0.8, t1: 1.65 });
      K.lean(0.8, 1.2, 0.2, 'D');
      K.lean(1.2, 1.6, -0.2, 'D');
    },
  ),
} as Record<string, OwnMove>;
