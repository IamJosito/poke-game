import { OwnMove } from '../frame';
import { go } from '../kit';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';
import { holding, resting } from './turns';

const MOVES: Record<string, OwnMove> = {
  'arm-thrust': ofPieces(
    1.6,
    995,
    [
      [0.1, 'typeFighting'],
      [0.38, 'volley'],
      [0.52, 'volley'],
      [0.66, 'volley'],
      [0.8, 'volley'],
      [0.94, 'punch'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.3);
      X.R(0.34, { stay: 0.75 });
      for (let i = 0; i < 5; i++) {
        const T = 0.38 + i * 0.14,
          y0 = [-20, 14, -4, 26, 0][i];
        K.strike('palma', i % 2 ? 'oro' : 'lucha', T - 0.1, T, {
          r: 21,
          dist: 50,
          dy: y0,
          hold: 0.04,
          tail: 0,
        });
        K.hit(T, i % 2 ? 'oro' : 'lucha', {
          w: [D.x, D.y + y0],
          n: 0,
          star: 28,
          ring: 34,
          sp: 6,
          push: 7,
          shake: 3,
        });
      }
    },
  ),
  'body-press': ofPieces(
    1.8,
    2776,
    [
      [0.1, 'typeFighting'],
      [0.7, 'quake'],
    ],
    (_t, s, _A, D) => {
      K.dk(0.4);
      K.size('A', 1.25, 0.1, 1.2);
      K.tint('A', 'metal', 0.6, 0.05, 1.2);
      X.R(0.7, { arc: 60, in: 0.45 });
      K.hit(0.7, 'metal', { a: 1.57, open: 2, R: 100, star: 60, ring: 110, n: 0, shake: 11 });
      s.d.s *= 1 - 0.22 * K.env(0.7, 1.2, 0.05, 0.3);
      K.cracks('roca', 0.7, 1.6);
      K.clouds('arena', { w: [D.x, D.foot - 4], t0: 0.7, t1: 1.6, n: 8, W: 170, H: 8, r: 12 });
    },
  ),
  'circle-throw': ofPieces(
    1.8,
    1742,
    [
      [0.1, 'typeFighting'],
      [1, 'heavyBlow'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.35);
      X.R(0.42, { stay: 0.8 });
      const u = span(t, 0.46, 1),
        q = u * TAU;
      if (u > 0 && u < 1) {
        s.d.x -= z * Math.sin(q) * 60;
        s.d.y -= (1 - Math.cos(q)) * 46;
        s.d.rot = -z * q;
        K.ln(X.arc(D.x - z * 20, D.y - 40, 62, 0, q, 0.8), 5, 'viento', 0.8);
      }
      K.hit(1, 'lucha', { R: 90, star: 56, n: 0, ring: 80, shake: 8 });
      K.clouds('arena', { w: [D.x, D.foot - 4], t0: 1, t1: 1.7, n: 7, H: 8, W: 140, r: 12 });
    },
  ),
  coaching: ofPieces(
    1.8,
    2988,
    [
      [0.1, 'typeFighting'],
      [0.9, 'statRiseHigh'],
    ],
    (_t, _s, A, _D, z) => {
      K.dk(0.2);
      K.icon('aviso', 'oro', 0.1, 0.7, { w: 'A', r: 16, dx: z * 34, dy: -74, mode: 'shake' });
      K.waves('oro', { w: 'A', to: [A.x - z * 100, A.y], t0: 0.15, n: 3 });
      K.lean(0.1, 0.6, -0.16);
      K.orbit('puno', 'lucha', { n: 4, R: 66, r: 12, t0: 0.6, t1: 1.7 });
      X.up(2, 'rojo', 0.9, 1.7);
    },
  ),
  'collision-course': ofPieces(
    2,
    3784,
    [
      [0.1, 'typeFighting'],
      [0.88, 'quake'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.5);
      const u = span(t, 0.1, 0.88),
        k = soft(span(t, 1.3, 1.7));
      go(s, inn(u) * (1 - k), 0, 24);
      s.a.y -= 150 * Math.sin(Math.PI * u);
      if (u < 1)
        for (let i = 0; i < 20; i++) {
          const [x, q] = K.pos('A');
          K.F(x - z * i * 6, q - i * 7, 22 - i, i / 20, i % 2 ? 'n' : 'lucha');
        }
      X.fh(0.88, 150, { shake: 11, flash: 0.5, star: 80 });
      K.cracks('lodo', 0.88, 1.8, { L: 140 });
    },
  ),
  'combat-torque': ofPieces(
    1.8,
    3828,
    [
      [0.05, 'typeFighting'],
      [0.7, 'heavyBlow'],
    ],
    (t, _s, A, _D, z) => {
      K.dk(0.35);
      K.sway(0.05, 0.35, 3, 60);
      K.clouds('oscuro', {
        w: [A.x - z * 50, A.foot - 8],
        t0: 0.05,
        t1: 0.9,
        n: 8,
        H: 12,
        W: 70,
        r: 12,
      });
      X.R(0.68, { in: 0.26, arc: 0 });
      if (t < 1.1)
        for (const q of [-1, 1])
          K.gl(
            'cadena',
            K.pos('A')[0] + q * 30,
            A.foot - 8 + (K.foot('A')[1] - A.foot),
            15 * K.env(0.05, 1.1),
            t * 26 * z,
            'oscuro',
          );
      K.hit(0.7, 'lucha', { R: 110, star: 60, n: 16, ring: 80, shake: 9 });
      K.crackle(0.7, 1.1, { p: 'lucha' });
    },
  ),
  'flying-press': ofPieces(
    2,
    2153,
    [
      [0.1, 'typeFighting'],
      [0.92, 'quake'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.35);
      const u = span(t, 0.12, 0.92),
        k = soft(span(t, 1.3, 1.75));
      go(s, soft(u) * (1 - k), 0, 6);
      s.a.y -= 130 * Math.sin(Math.PI * u);
      s.a.rot = z * 1.5 * K.env(0.4, 1.3);
      K.size('A', 1.12, 0.4, 1.2);
      for (const q of [-1, 1])
        K.gl(
          'ala',
          K.pos('A')[0] + q * 48,
          K.pos('A')[1] - 10,
          26 * K.env(0.2, 0.9),
          q * 0.4,
          'viento',
          0.9,
          1,
          q,
        );
      K.hit(0.92, 'lucha', {
        a: -1.57,
        open: 2.6,
        R: 130,
        n: 26,
        star: 70,
        ring: 110,
        shake: 10,
        flash: 0.35,
      });
      K.cracks('lodo', 0.92, 1.8);
    },
  ),
  'focus-blast': ofPieces(
    2.1,
    1574,
    [
      [0.05, 'typeFighting'],
      [0.92, 'quake'],
    ],
    () => {
      K.dk(0.6);
      K.gather('lucha', 0.05, 0.6, { w: 'M', R: 110, n: 28 });
      K.ball('lucha', 0.62, 0.92, { r: 27, grow: 0.55, tail: 12 });
      X.big(0.92, 'lucha', { R: 160 });
      K.cracks('lodo', 0.95, 1.8);
    },
  ),
  'force-palm': ofPieces(
    1.6,
    1406,
    [
      [0.02, 'typeFighting'],
      [0.55, 'punch'],
    ],
    () => {
      K.dk(0.45);
      K.gather('lucha', 0.02, 0.35, { R: 60 });
      X.R(0.55);
      K.strike('palma', 'lucha', 0.38, 0.55, { r: 30, dist: 80, hold: 0.3 });
      K.hit(0.55, 'lucha', { star: 0, n: 0, ring: 0, push: 20, shake: 7 });
      K.rings('lucha', { w: 'D', t0: 0.56, n: 4, gap: 0.08, R0: 18, R1: 120, sq: 1 });
      K.crackle(0.8, 1.4, { n: 3 });
    },
  ),
  'jump-kick': ofPieces(
    1.6,
    416,
    [
      [0.1, 'typeFighting'],
      [0.62, 'punch'],
    ],
    (_t, _s, _A, _D, z) => {
      K.dk(0.35);
      X.R(0.62, { arc: 96, in: 0.42, stay: 0.3 });
      K.strike('pie', 'lucha', 0.4, 0.62, { r: 26, q: z > 0 ? -2.4 : -0.75, dist: 100 });
      K.hit(0.62, 'lucha', { R: 95, n: 16, star: 58, shake: 7 });
    },
  ),
  'karate-chop': ofPieces(
    1.4,
    341,
    [
      [0.1, 'typeFighting'],
      [0.5, 'cut'],
    ],
    () => {
      K.dk(0.3);
      X.R(0.5, { arc: 20 });
      K.strike('palma', 'lucha', 0.3, 0.5, { r: 24, q: -1.57, dist: 100 });
      K.hit(0.5, 'lucha', { star: 50, n: 8, open: 1, a: 1.57 });
      K.cuts('luz', { t0: 0.48, q: 1.57, L: 62, w: 9, c: 0 });
    },
  ),
  'mat-block': ofPieces(1.7, 2197, [[0.1, 'typeFighting']], (t, _s, A, _D, z) => {
    K.dk(0.25);
    const u = out(span(t, 0.15, 0.45)),
      w = 1 - span(t, 1.4, 1.65),
      x = A.x + z * 62;
    if (u > 0)
      for (let i = 0; i < 9; i++)
        K.ln(
          [
            [x - 6 + (i % 2) * 2, A.foot - 4 - i * 14 * u],
            [x + 16, A.foot - 4 - i * 14 * u],
          ],
          11 * w,
          i % 4 ? 'arena' : 'planta',
        );
    K.shots('bola', 'rojo', {
      w: 'D',
      to: [x + z * 12, A.y],
      n: 3,
      t0: 0.5,
      gap: 0.14,
      fl: 0.22,
      r: 9,
      spr: 50,
    });
    K.hop(0.15, 0.35, 10);
  }),
  'meteor-assault': ofPieces(
    2.2,
    3037,
    [
      [0.05, 'typeFighting'],
      [0.98, 'heavyBlow'],
    ],
    (t, _s, _A, _D, z) => {
      K.dk(0.7);
      K.gather('luz', 0.05, 0.5, { R: 130, n: 30 });
      K.aura('lucha', { t0: 0.2, t1: 1, size: 18, n: 40 });
      X.R(0.98, { in: 0.22, stay: 0.35, gap: 20 });
      if (t > 0.74 && t < 1.05) {
        const [x, q] = K.pos('A');
        for (let i = 0; i < 26; i++)
          K.F(
            x - z * i * 10,
            q + (rnd(i) - 0.5) * 60 * (1 - i / 26),
            24 - i * 0.8,
            i / 26,
            i % 3 ? 'lucha' : 'luz',
          );
      }
      K.gl(
        'cuerno',
        K.pos('A')[0] + z * 40,
        K.pos('A')[1],
        40 * K.env(0.7, 1.05, 0.08, 0.08),
        z > 0 ? 0 : Math.PI,
        'luz',
      );
      X.big(0.98, 'lucha', { R: 170, star: 100, ring: 170 });
    },
  ),
  'no-retreat': ofPieces(
    1.9,
    2502,
    [
      [0.1, 'typeFighting'],
      [0.8, 'statRiseHigh'],
    ],
    (t, _s, A) => {
      K.dk(0.6);
      K.aura('rojo', { t0: 0.1, t1: 1.8, size: 16, n: 40, h: 1.5 });
      for (let i = 0; i < 6; i++)
        K.gl(
          'espada',
          A.x + (i - 2.5) * 34,
          A.foot - 2,
          22 * out(span(t, 0.1 + i * 0.05, 0.3 + i * 0.05)) * (1 - span(t, 1.6, 1.8)),
          Math.PI,
          'metal',
          1,
          i % 2,
        );
      K.quake(0.15, 0.5, 4);
      X.up(5, 'rojo', 0.8, 1.8);
    },
  ),
  octolock: ofPieces(1.9, 2577, [[0.1, 'typeFighting']], (t, _s, _A, D) => {
    K.dk(0.4);
    X.R(0.5, { stay: 0.85 });
    const u = out(span(t, 0.5, 0.8)),
      w = 1 - span(t, 1.45, 1.75);
    if (u > 0)
      for (let i = 0; i < 8; i++) {
        const q = (i / 8) * TAU + 0.2;
        K.ln(
          Array.from({ length: 9 }, (_, k) => {
            const f = k / 8;
            return [
              D.x + Math.cos(q + f * 1.6) * mix(120, 34, u) * (1 - f * 0.4),
              D.y + Math.sin(q + f * 1.6) * mix(90, 38, u) * (1 - f * 0.4),
            ];
          }),
          6 * w,
          i % 2 ? 'rosa' : 'rojo',
          1,
          i % 2,
        );
      }
    K.size('D', 0.88, 0.8, 1.5);
    K.hit(0.8, 'rosa', { n: 0, star: 30, ring: 60, sp: 8 });
  }),
  'power-up-punch': ofPieces(
    1.7,
    2489,
    [
      [0.1, 'typeFighting'],
      [0.55, 'punch'],
      [0.95, 'statRise'],
    ],
    () => {
      K.dk(0.35);
      X.R(0.54);
      K.strike('puno', 'rojo', 0.36, 0.55, { r: 28 });
      K.hit(0.55, 'rojo', { star: 50, n: 10 });
      K.aura('lucha', { t0: 0.75, t1: 1.6, n: 24 });
      X.up(1, 'rojo', 0.95, 1.62);
    },
  ),
  'rock-smash': ofPieces(
    1.5,
    858,
    [
      [0.1, 'typeFighting'],
      [0.5, 'punch'],
      [0.85, 'statFall'],
    ],
    (_t, _s, _A, D, z) => {
      K.dk(0.3);
      X.R(0.5);
      K.strike('puno', 'roca', 0.32, 0.5, { r: 26 });
      K.hit(0.5, 'roca', { star: 44, n: 0 });
      K.shots('piedra', 'roca', {
        w: 'D',
        to: [D.x + z * 90, D.y - 10],
        n: 9,
        t0: 0.5,
        gap: 0.01,
        fl: 0.55,
        spr: 170,
        arc: 60,
        r: 9,
        spin: 8,
        pop: 0,
      });
      X.down(1, 'metal', 0.85, 1.45);
    },
  ),
  'rolling-kick': ofPieces(
    1.6,
    646,
    [
      [0.1, 'typeFighting'],
      [0.62, 'punch'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.35);
      X.R(0.5, { stay: 0.55 });
      K.spin(0.3, 0.62, 1);
      if (t > 0.42 && t < 0.95)
        K.ln(
          X.arc(
            D.x,
            D.y,
            64,
            2.8 - 5 * out(span(t, 0.42, 0.7)),
            2.8 - 5 * inn(span(t, 0.55, 0.95)),
            0.5,
          ),
          11,
          'lucha',
        );
      K.strike('pie', 'lucha', 0.46, 0.62, { r: 22, dist: 60, dy: 6 });
      K.hit(0.62, 'lucha', { star: 50, n: 10 });
    },
  ),
  'sacred-sword': ofPieces(
    1.9,
    1879,
    [
      [0.1, 'typeFighting'],
      [0.68, 'cut'],
    ],
    (_t, _s, A) => {
      K.dk(0.6);
      const u = K.env(0.05, 0.72, 0.3, 0.1);
      K.gl('espada', A.x, A.y - 60 - 30 * u, 44 * u, 0, 'oro');
      K.lz([A.x, A.y - 70], 'oro', 120, u);
      X.R(0.7, { stay: 0.35 });
      K.cuts('oro', { t0: 0.68, q: 0.6, L: 118, w: 26, c: 20, len: 0.5 });
      K.cuts('lucha', { t0: 0.74, q: 0.6, L: 90, w: 12, c: 20 });
      K.hit(0.76, 'oro', { star: 60, ring: 110, R: 110, n: 18, flash: 0.45, shake: 8 });
    },
  ),
  'secret-sword': ofPieces(
    1.9,
    2016,
    [
      [0.1, 'typeFighting'],
      [0.78, 'impact'],
      [0.9, 'impact'],
      [1.02, 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.55);
      for (let i = 0; i < 3; i++) {
        const u = inn(span(t, 0.5 + i * 0.12, 0.78 + i * 0.12)),
          w0 = K.env(0.08 + i * 0.08, 0.86 + i * 0.12, 0.2, 0.06),
          q = [-0.7, 0, 0.7][i];
        K.gl(
          'espada',
          mix(A.x + z * 10, D.x, u) + Math.sin(q) * 60 * (1 - u),
          mix(A.y - 76, D.y, u),
          30 * w0,
          mix(q, z * 1.57, span(t, 0.4, 0.55)),
          (['lucha', 'aural', 'oro'] as const)[i],
        );
        K.hit(0.78 + i * 0.12, (['lucha', 'aural', 'oro'] as const)[i], {
          w: [D.x, D.y + (i - 1) * 24],
          star: 34 + i * 10,
          n: 4,
          ring: 50 + i * 14,
          push: 6,
        });
      }
    },
  ),
  'sky-uppercut': ofPieces(
    1.8,
    1194,
    [
      [0.1, 'typeFighting'],
      [0.6, 'heavyBlow'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.45);
      X.R(0.52, { stay: 0.7 });
      s.a.y -= 74 * Math.sin(Math.PI * span(t, 0.5, 1.25));
      K.strike('puno', 'lucha', 0.4, 0.6, { r: 32, q: 1.57, dist: 110, rot: -1.57 * z });
      K.hit(0.6, 'lucha', {
        a: -1.57,
        open: 0.9,
        R: 140,
        n: 26,
        star: 64,
        ring: 90,
        shake: 8,
        flash: 0.35,
      });
      s.d.y -= 46 * Math.sin(Math.PI * span(t, 0.6, 1.2));
      if (t > 0.56 && t < 1)
        K.ln(
          [
            [D.x, D.foot],
            [D.x, D.foot - 220 * span(t, 0.56, 0.75)],
          ],
          16 * (1 - span(t, 0.75, 1)),
          'lucha',
          0.8,
          1,
        );
    },
  ),
  'thunderous-kick': ofPieces(
    1.8,
    3342,
    [
      [0.05, 'typeFighting'],
      [0.72, 'heavyBlow'],
      [1.05, 'statFall'],
    ],
    () => {
      K.dk(0.6);
      K.crackle(0.05, 0.5, { w: 'A', n: 6 });
      K.ghosts(0.4, 0.8, 4, 26, 'elec');
      X.R(0.7, { arc: 40, in: 0.24 });
      K.strike('pie', 'elec', 0.52, 0.72, { r: 34, dist: 130 });
      K.hit(0.72, 'elec', { R: 110, n: 16, star: 70, ring: 100, flash: 0.45, shake: 9 });
      K.bolt(0.74, { w: 7 });
      X.down(1, 'metal', 1.05, 1.7);
    },
  ),
  'triple-arrows': ofPieces(
    2,
    3554,
    [
      [0.1, 'typeFighting'],
      [0.5, 'impact'],
      [0.68, 'impact'],
      [0.9, 'impact'],
      [1.2, 'statFall'],
    ],
    () => {
      K.dk(0.45);
      [0.5, 0.68, 0.9].forEach((T, i) => {
        K.shots('flecha', (['planta', 'oro', 'lucha'] as const)[i], {
          n: 1,
          t0: T - 0.3,
          fl: 0.3,
          r: 17 + i * 4,
          spr: 40,
          arc: [40, 10, -10][i],
          pop: 0,
        });
        K.hit(T, (['planta', 'oro', 'lucha'] as const)[i], {
          star: 34 + i * 14,
          ring: 46 + i * 20,
          n: i * 6,
          push: 6 + i * 5,
        });
      });
      X.down(1, 'metal', 1.2, 1.9);
      K.icon('diana', 'rojo', 0.1, 0.5, { r: 22 });
    },
  ),
  'triple-kick': ofPieces(
    1.9,
    752,
    [
      [0.1, 'typeFighting'],
      [0.46, 'punch'],
      [0.72, 'punch'],
      [1, 'heavyBlow'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.35);
      X.R(0.42, { stay: 0.9 });
      [0.46, 0.72, 1].forEach((T, i) => {
        K.strike('pie', (['luz', 'oro', 'lucha'] as const)[i], T - 0.12, T, {
          r: 18 + i * 7,
          dist: 60,
          dy: [26, 0, -26][i],
          hold: 0.06,
        });
        K.hit(T, (['luz', 'oro', 'lucha'] as const)[i], {
          w: [D.x, D.y + [26, 0, -26][i]],
          star: 32 + i * 15,
          ring: 40 + i * 22,
          n: i * 7,
          shake: 3 + i * 3,
        });
      });
    },
  ),
  'upper-hand': ofPieces(
    1.3,
    3872,
    [
      [0.1, 'typeFighting'],
      [0.36, 'punch'],
    ],
    (_t, _s, _A, _D, z) => {
      K.dk(0.3);
      K.ghosts(0.12, 0.4, 4, 24, 'luz');
      X.R(0.34, { in: 0.16, stay: 0.35, back: 0 });
      K.strike('palma', 'luz', 0.24, 0.36, { r: 25, dist: 90, q: z > 0 ? 2.4 : 0.7 });
      K.hit(0.36, 'lucha', { star: 48, n: 0, ring: 60 });
      K.size('D', 0.92, 0.38, 0.9);
      K.icon('aviso', 'luz', 0.42, 0.95, { r: 14, dy: -58 });
    },
  ),
  'victory-dance': ofPieces(
    2,
    3417,
    [
      [0.1, 'typeFighting'],
      [1.15, 'statRiseHigh'],
    ],
    () => {
      K.dk(0.35);
      K.hop(0.1, 0.34, 22);
      K.spin(0.34, 0.8, 2);
      K.hop(0.82, 1.1, 22);
      K.orbit('estrella', 'oro', {
        n: 7,
        R: 78,
        r: 11,
        spd: 7,
        spin: 5,
        t0: 0.1,
        t1: 1.6,
        rise: 1,
      });
      K.aura('lucha', { t0: 0.7, t1: 1.9 });
      X.up(3, 'oro', 1.15, 1.92);
    },
  ),
  'wake-up-slap': ofPieces(
    1.5,
    1331,
    [
      [0.1, 'typeFighting'],
      [0.56, 'punch'],
    ],
    () => {
      K.dk(0.25);
      K.icon('zeta', 'aural', 0.05, 0.5, { r: 13, dx: 26, dy: -56 });
      X.R(0.54);
      K.strike('palma', 'lucha', 0.4, 0.56, { r: 28, dist: 80 });
      K.hit(0.56, 'oro', { star: 56, n: 0, ring: 70, shake: 7 });
      K.icon('aviso', 'oro', 0.64, 1.3, { r: 16, dy: -62 });
      K.spin(0.56, 0.85, 1, 'D');
    },
  ),
  'meteor-assault:2': resting('lucha'),
  'octolock:n': holding(
    [
      [0.03, 'typeFighting'],
      [0.35, 'damage'],
      [0.5, 'statFallLow'],
    ],
    (_t, _s, _A, D) => {
      for (let i = 0; i < 8; i++) {
        const q = (i / 8) * TAU + 0.2;
        K.ln(
          Array.from({ length: 9 }, (_, k) => {
            const f = k / 8;
            return [
              D.x + Math.cos(q + f * 1.6) * 34 * (1 - f * 0.4),
              D.y + Math.sin(q + f * 1.6) * 38 * (1 - f * 0.4),
            ];
          }),
          6 * K.env(0.02, 1),
          i % 2 ? 'rosa' : 'rojo',
          1,
          i % 2,
        );
      }
      X.down(2, 'metal', 0.5, 1.05);
    },
  ),
};

export default MOVES;
