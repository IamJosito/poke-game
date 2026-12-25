import type { OwnMove } from '../frame';
import { inn, mix, out, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';

export default {
  'baddy-bad': ofPieces(
    1.9,
    3156,
    [
      [0.1, 'typeDark'],
      [0.85, 'impact'],
      [0.95, 'barrier'],
    ],
    () => {
      K.dk(0.65);
      K.shots('luna', 'oro', {
        n: 6,
        t0: 0.15,
        gap: 0.08,
        fl: 0.5,
        r: 13,
        arc: 34,
        spin: 5,
        spr: 60,
      });
      K.shots('corazon', 'oscuro', {
        n: 8,
        t0: 0.2,
        gap: 0.07,
        fl: 0.48,
        r: 12,
        arc: -24,
        face: 0,
        spr: 80,
      });
      K.hit(0.85, 'oscuro', { R: 110, n: 20, star: 48, ring: 90 });
      K.wall('oscuro', 0.95, 1.8, { rows: 2, k: 'luna', r: 14, d: 58 });
    },
  ),
  'beat-up': ofPieces(
    2,
    628,
    [
      [0.1, 'typeDark'],
      [0.3, 'volley'],
      [0.5, 'volley'],
      [0.7, 'volley'],
      [0.9, 'volley'],
      [1.12, 'impact'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.6);
      [
        [-1, 0.3],
        [1, 0.5],
        [-1, 0.7],
        [1, 0.9],
        [-1, 1.12],
      ].forEach(([k, T], i) => {
        const u = span(t, T - 0.2, T),
          w = 1 - span(t, T + 0.12, T + 0.3);
        if (u > 0 && w > 0)
          s.ghost.push({
            x: D.x - A.x + k * mix(170, 50, inn(u)),
            y: D.foot - A.foot,
            s: 0.8,
            op: 0.8 * w,
            tint: ['#221c38', 0.85],
          });
        K.hit(T, i % 2 ? 'oscuro' : 'rojo', {
          w: [D.x + k * 18, D.y + (i - 2) * 12],
          n: 0,
          star: 32 + i * 4,
          ring: 40,
          sp: 8,
          push: 6 * -k * z,
          shake: 4,
        });
      });
    },
  ),
  'brutal-swing': ofPieces(
    1.6,
    3112,
    [
      [0.1, 'typeDark'],
      [0.6, 'heavyBlow'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.5);
      X.R(0.5, { stay: 0.45 });
      s.a.rot =
        -z * 1.1 * Math.sin(Math.PI * span(t, 0.15, 0.55)) + z * TAU * soft(span(t, 0.5, 0.8));
      K.ln(
        X.arc(
          D.x,
          D.y + 10,
          90,
          z > 0 ? 3.4 : -0.3,
          z > 0 ? 3.4 - 4.4 * out(span(t, 0.5, 0.72)) : -0.3 + 4.4 * out(span(t, 0.5, 0.72)),
          0.55,
        ),
        15 * K.env(0.5, 0.95, 0.04, 0.25),
        'oscuro',
      );
      K.hit(0.6, 'oscuro', { star: 60, n: 14, R: 100, ring: 80, shake: 8 });
    },
  ),
  'ceaseless-edge': ofPieces(
    1.8,
    4270,
    [
      [0.1, 'typeDark'],
      [0.6, 'cut'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.6);
      X.R(0.62, { in: 0.28 });
      K.cuts('oscuro', { t0: 0.6, q: 0.5, L: 110, w: 24, c: 34, len: 0.5 });
      K.cuts('aural', { t0: 0.66, q: 0.5, L: 92, w: 7, c: 34 });
      K.hit(0.66, 'oscuro', { star: 60, n: 10, ring: 80, shake: 7 });
      for (let i = 0; i < 7; i++) {
        const u = span(t, 0.75 + i * 0.03, 1.05 + i * 0.03);
        if (u > 0)
          K.gl(
            'pua',
            D.x + (i - 3) * 26,
            D.foot - 4 - Math.sin(u * Math.PI) * 30,
            11 * (1 - span(t, 1.5, 1.7)),
            u * 6,
            'oscuro',
          );
      }
    },
  ),
  comeuppance: ofPieces(
    1.8,
    4588,
    [
      [0.1, 'typeDark'],
      [0.82, 'explosion'],
    ],
    (t, _s, A, D) => {
      K.dk(0.6);
      K.blinkA(0.05, 0.35);
      K.aura('rojo', { t0: 0.2, t1: 0.85, size: 15, n: 32 });
      for (let i = 0; i < 6; i++) {
        const q = (i / 6) * TAU,
          u = span(t, 0.45 + i * 0.03, 0.78 + i * 0.03);
        if (u > 0 && u < 1)
          K.gl(
            'zarpa',
            mix(A.x, D.x, u) + Math.cos(q) * 60 * Math.sin(u * Math.PI),
            mix(A.y, D.y, u) + Math.sin(q) * 60 * Math.sin(u * Math.PI),
            18,
            u * 9,
            i % 2 ? 'rojo' : 'oscuro',
          );
      }
      K.hit(0.82, 'rojo', { R: 125, star: 74, n: 16, ring: 110, flash: 0.4, shake: 10 });
    },
  ),
  'dark-void': ofPieces(2.1, 1375, [[0.1, 'typeDark']], (t, s, _A, D) => {
    K.dk(0.9);
    const u = out(span(t, 0.15, 0.8)),
      w = 1 - span(t, 1.7, 2);
    for (let i = 0; i < 44; i++) {
      const f = i / 44,
        q = f * TAU * 3 - t * 5;
      K.F(
        D.x + Math.cos(q) * 82 * f * u,
        D.foot - 6 + Math.sin(q) * 26 * f * u,
        (8 + 6 * f) * w,
        0.1 + 0.5 * f,
        i % 3 ? 'oscuro' : 'sombra',
        1,
      );
    }
    s.d.y += 16 * K.env(0.6, 1.8, 0.4, 0.3);
    K.tint('D', 'oscuro', 0.8, 0.6, 1.9, 0);
    for (const k of [-1, 1])
      K.gl('ojo', s.w / 2 + k * 40, (50 * s.h) / 238, 22 * K.env(0.3, 1.7), k * 0.3, 'rojo', 1, 1);
    K.icon('zeta', 'sombra', 1.2, 1.95, { r: 16, dx: 26, dy: -56, mode: 'float' });
  }),
  'darkest-lariat': ofPieces(
    1.8,
    2763,
    [
      [0.1, 'typeDark'],
      [0.66, 'blow'],
      [0.9, 'heavyBlow'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.6);
      X.R(0.6, { in: 0.4, stay: 0.55, arc: 0 });
      s.a.rot = z * TAU * 3 * soft(span(t, 0.2, 1.1));
      const [x, q] = K.pos('A');
      for (let i = 0; i < 26; i++) {
        const w = (i / 26) * TAU + t * 18;
        K.F(
          x + Math.cos(w) * 66,
          q - 10 + Math.sin(w) * 22,
          12 * K.env(0.2, 1.1),
          0.1 + 0.3 * (i % 2),
          i % 3 ? 'oscuro' : 'rojo',
          Math.sin(w) < 0 ? 1 : 0,
        );
      }
      K.hit(0.66, 'oscuro', { star: 44, n: 8 });
      K.hit(0.9, 'rojo', { star: 64, n: 14, ring: 90, shake: 8 });
    },
  ),
  embargo: ofPieces(1.7, 1039, [[0.1, 'typeDark']], (t, _s, _A, D) => {
    K.dk(0.55);
    K.icon('bayas', 'rojo', 0.1, 1.5, { r: 20, dy: -4 });
    for (const Q of [0.6, -0.6])
      K.ln(
        [
          [
            D.x - Math.cos(Q) * 60 * out(span(t, 0.35, 0.6)),
            D.y - Math.sin(Q) * 50 * out(span(t, 0.35, 0.6)),
          ],
          [
            D.x + Math.cos(Q) * 60 * out(span(t, 0.35, 0.6)),
            D.y + Math.sin(Q) * 50 * out(span(t, 0.35, 0.6)),
          ],
        ],
        9 * (t > 0.35 ? 1 - span(t, 1.4, 1.55) : 0),
        'oscuro',
      );
    K.icon('candado', 'oscuro', 0.6, 1.55, { r: 18, mode: 'shake' });
    K.hit(0.6, 'oscuro', { n: 0, star: 26, ring: 60, sp: 8 });
  }),
  'false-surrender': ofPieces(
    1.8,
    3753,
    [
      [0.1, 'typeDark'],
      [0.85, 'sting'],
    ],
    (_t, s, _A, _D, z) => {
      K.dk(0.45);
      K.lean(0.05, 0.6, 0.5);
      s.a.y += 8 * K.env(0.05, 0.6);
      K.icon('gota', 'agua', 0.1, 0.55, { w: 'A', r: 9, dx: z * 26, dy: -40 });
      X.R(0.84, { in: 0.16, stay: 0.3, gap: 40, back: 0 });
      K.strike('aguja', 'oscuro', 0.7, 0.85, { r: 34, dist: 120, rot: 0 });
      K.hit(0.85, 'oscuro', {
        star: 58,
        n: 10,
        ring: 80,
        a: z > 0 ? 0 : Math.PI,
        open: 1,
        R: 120,
        shake: 8,
      });
    },
  ),
  'feint-attack': ofPieces(
    1.7,
    509,
    [
      [0.1, 'typeDark'],
      [0.75, 'punch'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.6);
      s.a.op = 1 - K.env(0.12, 0.62, 0.15, 0.05);
      K.clouds('oscuro', { w: 'A', t0: 0.1, t1: 0.7, n: 7, r: 14, W: 80, H: 60 });
      if (t > 0.6) s.a.x += z * (Math.abs(D.x - A.x) + 58) * (1 - soft(span(t, 1.1, 1.45)));
      if (t > 0.6) s.a.y += (D.foot - A.foot) * (1 - soft(span(t, 1.1, 1.45)));
      K.strike('puno', 'oscuro', 0.62, 0.75, { r: 26, q: z > 0 ? 0 : Math.PI, dist: 60 });
      K.hit(0.75, 'sombra', { star: 54, n: 10, ring: 70, push: -12, shake: 7 });
    },
  ),
  'fiery-wrath': ofPieces(
    2,
    4040,
    [
      [0.1, 'typeDark'],
      [0.9, 'impact'],
    ],
    (_t, _s, A, D, z) => {
      K.dk(0.8);
      for (const k of [-1, 1])
        K.gl('ojo', A.x + k * 20, A.y - 80, 16 * K.env(0.05, 1.1), k * 0.3, 'rojo');
      for (let i = 0; i < 6; i++) {
        const T = 0.35 + i * 0.08,
          x = mix(A.x + z * 40, D.x + z * 20, i / 5),
          q = mix(A.foot, D.foot, i / 5);
        K.flames(
          x,
          q,
          46,
          90 + i * 10,
          11,
          12,
          K.env(T, T + 0.8, 0.1, 0.25),
          i * 5,
          i % 2 ? 'v' : 'oscuro',
        );
      }
      K.hit(0.9, 'oscuro', { R: 125, n: 24, star: 50, ring: 100, shake: 8 });
    },
  ),
  'foul-play': ofPieces(
    1.8,
    1649,
    [
      [0.1, 'typeDark'],
      [0.8, 'heavyBlow'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.65);
      X.R(0.5, { in: 0.24, stay: 0.65 });
      const u = span(t, 0.52, 0.8);
      if (u > 0) {
        s.d.x -= z * Math.sin(u * Math.PI) * 50;
        s.d.y -= Math.sin(u * Math.PI) * 40;
        s.d.rot = -z * TAU * soft(u);
      }
      K.hit(0.8, 'oscuro', { star: 66, n: 14, ring: 90, R: 105, shake: 9 });
      K.strike('mano', 'sombra', 0.42, 0.54, { r: 20, dist: 40, hold: 0.2 });
      K.clouds('oscuro', { w: [D.x, D.foot], t0: 0.8, t1: 1.6, n: 7, H: 8, r: 12 });
    },
  ),
  'hone-claws': ofPieces(
    1.6,
    1543,
    [
      [0.1, 'typeDark'],
      [0.15, 'cut'],
      [0.38, 'cut'],
      [0.61, 'cut'],
      [0.85, 'statRiseHigh'],
    ],
    (_t, _s, A, _D, z) => {
      K.dk(0.45);
      [0.15, 0.38, 0.61].forEach((T, i) => {
        K.cuts(i % 2 ? 'luz' : 'oscuro', { at: 'A', t0: T, q: i % 2 ? 2.2 : 0.9, L: 46, w: 10 });
        K.sparks(T + 0.08, A.x + z * 20, A.y - 10, { n: 8, R: 40, c: 'oro' });
      });
      for (let i = 0; i < 3; i++)
        K.gl('zarpa', A.x + (i - 1) * 20 + z * 8, A.y - 80, 14 * K.env(0.7, 1.5), 0.4, 'luz');
      X.up(2, 'rojo', 0.85, 1.52);
    },
  ),
  'hyperspace-fury': ofPieces(
    2.2,
    2657,
    [
      [0.1, 'typeDark'],
      [0.34, 'volley'],
      [0.64, 'volley'],
      [0.79, 'volley'],
      [0.94, 'volley'],
      [1.3, 'explosion'],
      [1.6, 'statFall'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.8);
      for (let i = 0; i < 6; i++) {
        const T = 0.3 + i * 0.15,
          Q = i * 1.9,
          x = D.x + Math.cos(Q) * 84,
          q = D.y + Math.sin(Q) * 60,
          k = K.env(T - 0.14, T + 0.24, 0.1, 0.1);
        K.gl('bola', x, q, 24 * k, 0, 'oscuro', 1, 1);
        K.ln(X.arc(x, q, 26 * k, 0, TAU), 4 * k, i % 2 ? 'oro' : 'rosa', 1, 1);
        K.strike('puno', i % 2 ? 'sombra' : 'oscuro', T - 0.06, T + 0.04, {
          r: 24,
          q: Q,
          dist: 76,
          hold: 0.08,
          tail: 0,
        });
        K.hit(T + 0.04, i % 2 ? 'rosa' : 'oscuro', {
          n: 3,
          star: 34 + i * 5,
          ring: 46,
          push: 6,
          shake: 5,
        });
      }
      X.big(1.3, 'sombra', { flash: 0.5 });
      X.down(1, 'metal', 1.6, 2.15, 'A');
    },
  ),
  'jaw-lock': ofPieces(
    1.8,
    3262,
    [
      [0.1, 'typeDark'],
      [0.62, 'bite'],
    ],
    (_t, _s, A, D, z) => {
      K.dk(0.6);
      X.R(0.58, { stay: 0.75 });
      K.jaws('oscuro', 0.36, 0.62, { r: 54 });
      K.hit(0.62, 'oscuro', { star: 54, n: 10, ring: 70, shake: 9 });
      const q = K.env(0.7, 1.4);
      for (let i = 0; i < 5; i++)
        K.gl(
          'eslabon',
          mix(A.x + z * 180, D.x, i / 4),
          mix(D.y + 26, D.y + 20, i / 4),
          13 * q,
          0,
          'metal',
        );
      K.icon('candado', 'oscuro', 0.85, 1.6, { r: 15, dy: -56 });
    },
  ),
  'kowtow-cleave': ofPieces(
    1.8,
    4376,
    [
      [0.1, 'typeDark'],
      [0.86, 'cut'],
    ],
    (_t, s) => {
      K.dk(0.55);
      K.lean(0.05, 0.62, 0.6);
      s.a.y += 10 * K.env(0.05, 0.62);
      X.R(0.83, { in: 0.18, gap: 46, back: 0 });
      K.cuts('rojo', { t0: 0.8, q: 1.57, L: 120, w: 24, c: 8, len: 0.5 });
      K.hit(0.86, 'rojo', { star: 70, R: 115, n: 14, ring: 100, flash: 0.35, shake: 9 });
    },
  ),
  'lash-out': ofPieces(
    1.7,
    3673,
    [
      [0.1, 'typeDark'],
      [0.54, 'cut'],
      [0.66, 'cut'],
      [0.82, 'cut'],
    ],
    () => {
      K.dk(0.6);
      K.icon('cruz', 'rojo', 0.05, 0.5, { w: 'A', r: 14, dx: 26, dy: -70, mode: 'beat' });
      K.tint('A', 'oscuro', 0.6, 0.05, 1.1, 1);
      X.R(0.5, { stay: 0.6 });
      [
        [0.5, 0.7],
        [0.62, 2.3],
        [0.76, 1.5],
      ].forEach(([T, Q], i) =>
        K.cuts(i % 2 ? 'rojo' : 'oscuro', { t0: T, q: Q, L: 86, w: 19, c: 18 }),
      );
      for (const T of [0.54, 0.66, 0.82])
        K.hit(T, 'oscuro', { n: 5, star: 38 + (T - 0.5) * 60, ring: 60, push: 7 });
    },
  ),
  'night-daze': ofPieces(
    2,
    1954,
    [
      [0.05, 'typeDark'],
      [0.85, 'impact'],
    ],
    (t, _s, A) => {
      K.dk(0.85);
      K.gather('rosa', 0.05, 0.55, { R: 110 });
      for (let k = 0; k < 3; k++) {
        const u = out(span(t, 0.55 + k * 0.1, 1.2 + k * 0.1));
        if (u > 0 && u < 1)
          for (let i = 0; i < 30; i++) {
            const q = (i / 30) * TAU;
            K.F(
              A.x + Math.cos(q) * 330 * u,
              A.y + Math.sin(q) * 190 * u,
              13 * (1 - u * 0.6),
              0.1 + u * 0.5,
              k % 2 ? 'rosa' : 'oscuro',
              i % 2,
            );
          }
      }
      K.hit(0.85, 'rosa', { R: 125, n: 22, star: 58, ring: 110, flash: 0.35, shake: 7 });
    },
  ),
  obstruct: ofPieces(
    1.7,
    3399,
    [
      [0.1, 'typeDark'],
      [0.95, 'statFallLow'],
    ],
    (_t, _s, A, _D, z) => {
      K.dk(0.5);
      K.icon('cruz', 'oscuro', 0.1, 1.5, { w: 'A', r: 46, dx: z * 30 });
      K.hit(0.7, 'oscuro', { w: [A.x + z * 44, A.y], n: 0, star: 40, ring: 80, push: 0, sp: 14 });
      K.shots('bola', 'rojo', {
        w: 'D',
        to: [A.x + z * 44, A.y],
        n: 1,
        t0: 0.4,
        fl: 0.3,
        r: 12,
        spr: 0,
        pop: 0,
      });
      X.down(2, 'metal', 0.95, 1.6);
    },
  ),
  'parting-shot': ofPieces(
    1.9,
    2290,
    [
      [0.1, 'typeDark'],
      [0.85, 'statFallLow'],
    ],
    (t, s, A, _D, z) => {
      K.dk(0.45);
      K.icon('aviso', 'oscuro', 0.08, 0.5, { w: 'A', r: 14, dx: z * 32, dy: -70 });
      K.shots('aviso', 'oscuro', { n: 3, t0: 0.25, gap: 0.12, fl: 0.35, r: 14, face: 0 });
      K.hit(0.7, 'oscuro', { star: 34, n: 0, ring: 50, sp: 8 });
      X.down(2, 'rojo', 0.85, 1.5);
      s.a.x -= z * 150 * inn(span(t, 1.05, 1.35)) * (1 - span(t, 1.7, 1.85));
      s.a.op = 1 - K.env(1.2, 1.85, 0.15, 0.12);
      K.clouds('arena', { w: [A.x, A.foot - 4], t0: 1, t1: 1.6, n: 6, H: 6, r: 10 });
    },
  ),
  'power-trip': ofPieces(
    1.8,
    2913,
    [
      [0.05, 'typeDark'],
      [0.75, 'heavyBlow'],
    ],
    () => {
      K.dk(0.6);
      K.aura('oscuro', { t0: 0.05, t1: 1, size: 15, n: 32 });
      X.up(3, 'rosa', 0.05, 0.6);
      K.size('A', 1.15, 0.1, 1.1);
      X.R(0.73, { in: 0.28 });
      K.strike('puno', 'sombra', 0.54, 0.75, { r: 40, dist: 120 });
      K.hit(0.75, 'sombra', { R: 115, star: 68, n: 18, ring: 100, shake: 9 });
    },
  ),
  punishment: ofPieces(
    1.8,
    1269,
    [
      [0.05, 'statRiseHigh'],
      [0.1, 'typeDark'],
      [0.72, 'cut'],
    ],
    () => {
      K.dk(0.6);
      X.up(3, 'oro', 0.05, 0.6, 'D');
      X.R(0.68, { arc: 40, in: 0.38 });
      K.strike('zarpa', 'rojo', 0.5, 0.72, { r: 44, q: -1.2, dist: 110 });
      K.hit(0.72, 'oscuro', { star: 70, R: 110, n: 16, ring: 90, flash: 0.35, shake: 9 });
      K.cuts('rojo', { t0: 0.7, n: 2, gap: 0.05, q: 0.8, sep: 30, L: 80, w: 15 });
    },
  ),
  pursuit: ofPieces(
    1.6,
    491,
    [
      [0.1, 'typeDark'],
      [0.62, 'cut'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.55);
      for (let i = 1; i < 5; i++) {
        const u = inn(span(t, 0.1 + i * 0.05, 0.56 + i * 0.03));
        if (u > 0 && u < 1)
          s.ghost.push({
            x: (D.x - A.x - z * 40) * u,
            y: (D.foot - A.foot) * u - 10 * i,
            op: 0.5,
            tint: ['#221c38', 0.9],
          });
      }
      X.R(0.6, { in: 0.3 });
      K.hit(0.62, 'oscuro', { star: 52, n: 14, ring: 70, shake: 7 });
      K.cuts('sombra', { t0: 0.58, q: 0.3, L: 70, w: 14 });
    },
  ),
  quash: ofPieces(1.6, 1662, [[0.1, 'typeDark']], (t, s, _A, D) => {
    K.dk(0.5);
    const u = inn(span(t, 0.25, 0.55));
    K.gl('palma', D.x, mix(-30, D.y - 40, u), 40 * (1 - span(t, 1.05, 1.2)), Math.PI, 'oscuro');
    s.d.s *= 1 - 0.2 * K.env(0.55, 1.4, 0.05, 0.25);
    K.hit(0.55, 'oscuro', { w: [D.x, D.y - 40], n: 0, star: 34, ring: 60, push: 0, shake: 7 });
    K.icon('reloj', 'aural', 0.9, 1.52, { r: 15, dx: 40, dy: -50, spin: 5 });
  }),
  ruination: ofPieces(
    2,
    4389,
    [
      [0.1, 'typeDark'],
      [1, 'explosion'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.85);
      K.wash('rojo', 0.16, 0.2, 1.8);
      for (let i = 0; i < 5; i++) {
        const q = (i / 5) * TAU - 1.57;
        K.gl(
          'calavera',
          D.x + Math.cos(q) * mix(120, 40, out(span(t, 0.2, 0.9))),
          D.y + Math.sin(q) * mix(90, 36, out(span(t, 0.2, 0.9))),
          19 * K.env(0.15, 1.1, 0.2, 0.1),
          0,
          i % 2 ? 'rojo' : 'oscuro',
        );
      }
      K.hit(1, 'rojo', { R: 120, n: 22, star: 66, ring: 130, shake: 9 });
      K.tint('D', 'oscuro', 0.8, 0.95, 1.9, 0);
    },
  ),
  snarl: ofPieces(
    1.7,
    1936,
    [
      [0.1, 'typeDark'],
      [0.3, 'bite'],
      [0.72, 'bite'],
      [0.95, 'statFall'],
    ],
    () => {
      K.dk(0.55);
      K.jaws('oscuro', 0.1, 0.3, { w: 'M', r: 20, again: 1 });
      K.waves('oscuro', { t0: 0.25, n: 6, gap: 0.1, r1: 54, sq: 1.2 });
      K.waves('rojo', { t0: 0.3, n: 5, gap: 0.1, r1: 40 });
      K.hit(0.72, 'oscuro', { star: 40, n: 8 });
      K.sway(0.7, 1.3, 4, 50, 'D');
      X.down(1, 'rosa', 0.95, 1.62);
    },
  ),
  snatch: ofPieces(1.5, 871, [[0.1, 'typeDark']], (_t, _s, _A, D) => {
    K.dk(0.5);
    X.R(0.5, { in: 0.2, gap: 20, stay: 0.25, arc: 30 });
    K.strike('mano', 'sombra', 0.4, 0.56, { r: 26, q: 1.57, dist: 40, dy: -46 });
    K.drain('oro', {
      k: 'estrella',
      from: [D.x, D.y - 50],
      n: 5,
      t0: 0.56,
      t1: 0.7,
      r: 11,
      arc: 30,
    });
    K.rings('oro', { t0: 1.05, n: 1 });
  }),
  thief: ofPieces(
    1.7,
    155,
    [
      [0.1, 'typeDark'],
      [0.55, 'punch'],
    ],
    () => {
      K.dk(0.55);
      X.R(0.52, { in: 0.24 });
      K.ghosts(0.3, 0.6, 3, 20, 'oscuro');
      K.strike('mano', 'oscuro', 0.38, 0.55, { r: 24, dist: 70 });
      K.hit(0.55, 'oscuro', { star: 40, n: 6 });
      K.drain('oro', { k: 'bayas', n: 1, t0: 0.66, t1: 0.7, r: 14, arc: 30 });
    },
  ),
  'throat-chop': ofPieces(
    1.6,
    2807,
    [
      [0.1, 'typeDark'],
      [0.56, 'punch'],
    ],
    (_t, _s, _A, D, z) => {
      K.dk(0.55);
      X.R(0.54);
      K.strike('palma', 'oscuro', 0.36, 0.56, { r: 28, q: z > 0 ? 2.6 : 0.5, dist: 90, dy: -10 });
      K.hit(0.56, 'oscuro', { star: 56, n: 8, w: [D.x - z * 14, D.y - 10], shake: 8 });
      K.icon('nota', 'aural', 0.65, 1.5, { r: 16, dy: -58 });
      K.ln(
        [
          [D.x - 18, D.y - 76],
          [D.x + 18, D.y - 40],
        ],
        5 * K.env(0.8, 1.5, 0.06, 0.12),
        'rojo',
      );
    },
  ),
  'topsy-turvy': ofPieces(1.7, 2396, [[0.1, 'typeDark']], (t, s, _A, D) => {
    K.dk(0.45);
    s.d.rot = Math.PI * soft(span(t, 0.3, 0.8)) * (1 - soft(span(t, 1.2, 1.55)));
    const Q = Math.PI * soft(span(t, 0.3, 0.8));
    for (const k of [-1, 0, 1])
      K.gl('flecha', D.x + k * 26, D.y - 72, 13 * K.env(0.05, 1.4), Q, Q > 1.57 ? 'rojo' : 'cura');
    K.rings('sombra', { w: 'D', t0: 0.3, n: 3 });
    K.ln(X.arc(D.x, D.y, 66, t * 6, t * 6 + 3.6), 5 * K.env(0.25, 1.2), 'sombra');
  }),
  torment: ofPieces(1.7, 765, [[0.1, 'typeDark']], (t, _s, _A, D) => {
    K.dk(0.6);
    K.icon('mascara', 'oscuro', 0.1, 0.8, { w: 'A', r: 22, dy: -76, mode: 'shake' });
    for (let i = 0; i < 6; i++) {
      const q = (i / 6) * TAU - t * 3;
      K.gl(
        'cruz',
        D.x + Math.cos(q) * 52,
        D.y - 14 + Math.sin(q) * 30,
        13 * K.env(0.4, 1.5),
        0,
        i % 2 ? 'rojo' : 'oscuro',
        1,
        Math.sin(q) < 0,
      );
    }
    K.sway(0.6, 1.4, 3, 40, 'D');
    K.tint('D', 'oscuro', 0.5, 0.6, 1.5, 1);
  }),
  'wicked-blow': ofPieces(
    1.8,
    3903,
    [
      [0.1, 'typeDark'],
      [0.72, 'cut'],
    ],
    (_t, _s, _A, D, z) => {
      K.dk(0.85);
      X.R(0.7, { in: 0.2, back: 16 });
      const u = K.env(0.5, 1, 0.06, 0.2);
      if (u > 0)
        K.ln(
          [
            [D.x - z * 170, D.y + 14],
            [D.x + z * 30, D.y],
          ],
          18 * u,
          'oscuro',
        );
      K.strike('puno', 'oscuro', 0.52, 0.72, { r: 42, dist: 130 });
      K.hit(0.72, 'rojo', { R: 140, star: 90, n: 10, ring: 130, flash: 0.6, shake: 12, push: 24 });
      K.cuts('rojo', { t0: 0.72, n: 2, gap: 0, q: 0.8, dq: 1.55, L: 80, w: 11, c: 0 });
    },
  ),
  'wicked-torque': ofPieces(
    1.8,
    4787,
    [
      [0.1, 'typeDark'],
      [0.7, 'heavyBlow'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.6);
      K.sway(0.05, 0.35, 3, 60);
      X.R(0.68, { in: 0.26, arc: 0 });
      if (t < 1.1)
        for (const q of [-1, 1]) {
          const x = K.pos('A')[0] + q * 30,
            w = K.foot('A')[1] - 8;
          K.gl('cadena', x, w, 15 * K.env(0.05, 1.1), t * 26 * z, 'oscuro');
          for (let i = 0; i < 6; i++)
            K.F(x - z * i * 9, w - i * 2, (11 - i * 1.5) * K.env(0.1, 1.1), i / 6, 'sombra');
        }
      for (const k of [-1, 1])
        K.ln(
          [
            [K.pos('A')[0] + z * 30, K.pos('A')[1] + k * 10],
            [D.x + z * 20, D.y + k * 24],
          ],
          5,
          'oro',
          0.6 * K.env(0.1, 0.7),
        );
      K.hit(0.7, 'oscuro', { R: 120, star: 62, n: 22, ring: 90, shake: 9 });
    },
  ),
} satisfies Record<string, OwnMove>;
