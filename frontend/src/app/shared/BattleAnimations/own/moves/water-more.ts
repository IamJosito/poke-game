import { OwnMove } from '../frame';
import { go } from '../kit';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';
import { holding, resting } from './turns';

const MOVES: Record<string, OwnMove> = {
  'aqua-cutter': ofPieces(
    1.5,
    3492,
    [
      [0.03, 'typeWater'],
      [0.5, 'cut'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.4);
      K.gather('agua', 0.03, 0.35, { w: 'M', R: 50 });
      const f = K.env(0.36, 1, 0.04, 0.2),
        q = mix(-34, 34, soft(span(t, 0.4, 0.95)));
      if (f > 0)
        K.ln(
          [
            [A.mx, A.my],
            [D.x + z * 90, D.y + q],
          ],
          5 * f,
          'aural',
        );
      K.cuts('agua', { t0: 0.5, q: 1.2, L: 70, w: 14, c: 6 });
      K.hit(0.6, 'agua', { star: 40, n: 10, sp: 18 });
    },
  ),
  'aqua-step': ofPieces(
    1.9,
    3019,
    [
      [0.1, 'typeWater'],
      [0.85, 'punch'],
      [1.25, 'statRise'],
    ],
    (_t, _s, A, D) => {
      K.dk(0.3);
      K.hop(0.05, 0.25, 14);
      K.hop(0.28, 0.48, 14);
      for (let i = 0; i < 4; i++)
        K.rings('agua', {
          w: [mix(A.x, D.x, i / 4), mix(A.foot, D.foot, i / 4)],
          t0: 0.1 + i * 0.14,
          n: 1,
          sq: 0.3,
          R1: 40,
        });
      X.R(0.84, { in: 0.4, arc: 30 });
      K.spin(0.5, 0.82, 1);
      K.strike('pie', 'agua', 0.66, 0.85, { r: 24, dist: 80 });
      K.hit(0.85, 'agua', { star: 48, n: 16 });
      X.up(1, 'aural', 1.25, 1.85);
    },
  ),
  'bouncy-bubble': ofPieces(
    1.9,
    2184,
    [
      [0.1, 'typeWater'],
      [0.82, 'impact'],
      [1.25, 'healing'],
    ],
    (t, _s, A, D) => {
      K.dk(0.35);
      const u = span(t, 0.2, 0.8),
        k = Math.abs(Math.cos(u * Math.PI * 2.5));
      if (t < 0.82 && t > 0.1)
        K.gl(
          'burbuja',
          mix(A.mx, D.x, u),
          mix(A.foot, D.foot, u) - 20 - k * 70 * (1 - u * 0.4),
          28 * span(t, 0.1, 0.25),
          0,
          'agua',
        );
      K.hit(0.82, 'agua', { star: 0, R: 105, n: 22, ring: 90 });
      K.drain('agua', { k: 'burbuja', n: 9, t0: 0.95, t1: 1.3, r: 9 });
      K.heal(1.25, 1.85, 'A', 'agua');
    },
  ),
  bubble: ofPieces(
    1.8,
    323,
    [
      [0.1, 'typeWater'],
      [0.85, 'volley'],
      [0.99, 'volley'],
      [1.1, 'statFall'],
      [1.2, 'volley'],
    ],
    () => {
      K.dk(0.2);
      K.shots('burbuja', 'agua', {
        n: 13,
        t0: 0.15,
        gap: 0.07,
        fl: 0.7,
        r: 13,
        arc: 44,
        spr: 110,
        pop: 0.7,
      });
      X.down(1, 'aural', 1.1, 1.75);
    },
  ),
  'chilling-water': ofPieces(
    1.6,
    3448,
    [
      [0.1, 'typeWater'],
      [0.9, 'statFall'],
    ],
    () => {
      K.dk(0.3);
      K.jet('agua', { t0: 0.15, t1: 0.75, r0: 5, r1: 12, n: 30, arc: 34 });
      K.tint('D', 'hielo', 0.5, 0.65, 1.5, 3);
      K.sway(0.75, 1.4, 1.6, 60, 'D');
      K.rain('gota', 'hielo', { t0: 0.7, t1: 1.1, n: 8, r: 6, h: 0, slant: 0 });
      X.down(1, 'rojo', 0.9, 1.5);
    },
  ),
  clamp: ofPieces(
    1.7,
    155,
    [
      [0.1, 'typeWater'],
      [0.6, 'blow'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.35);
      X.R(0.5, { stay: 0.6 });
      const u = inn(span(t, 0.4, 0.6)),
        w = K.env(0.3, 1.3);
      for (const q of [-1, 1])
        K.gl('escudo', D.x + q * mix(70, 24, u), D.y, 42 * w, q * 1.57, 'aural', 1, q < 0);
      K.hit(0.6, 'agua', { star: 40, n: 8 });
      K.size('D', 0.85, 0.6, 1.2);
      K.rise('burbuja', 'agua', { w: 'D', t0: 0.5, n: 8 });
    },
  ),
  'fishious-rend': ofPieces(
    1.8,
    2458,
    [
      [0.1, 'typeWater'],
      [0.66, 'bite'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.45);
      X.R(0.6, { in: 0.24 });
      K.aura('agua', { t0: 0.1, t1: 0.7, size: 14 });
      K.jaws('agua', 0.4, 0.66, { r: 50 });
      K.hit(0.66, 'agua', { R: 110, n: 22, star: 50 });
      [
        [-30, -20],
        [26, 10],
      ].forEach(([x, q], i) =>
        K.gl('gota', D.x + x, D.y + q - 40 * span(t, 0.7, 1.2), 14 * K.env(0.7, 1.3), i, 'agua'),
      );
    },
  ),
  'flip-turn': ofPieces(
    1.7,
    2471,
    [
      [0.1, 'typeWater'],
      [0.55, 'impact'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.3);
      const u = span(t, 0.2, 0.55),
        k = out(span(t, 0.58, 1.1));
      go(s, inn(u) * (1 - k), 10);
      s.a.rot = -z * TAU * span(t, 0.55, 0.95);
      K.hit(0.55, 'agua', { star: 46, n: 14 });
      if (t > 0.15 && t < 1.2) {
        const [x, q] = K.pos('A');
        for (let i = 0; i < 16; i++)
          K.F(
            x - z * i * 7 * (t < 0.56 ? 1 : -1),
            q + Math.sin(i + t * 9) * 8,
            13 - i * 0.7,
            i / 16,
            'agua',
          );
      }
      K.rings('viento', { w: 'A', t0: 1.1, n: 1, R1: 60 });
    },
  ),
  'hydro-cannon': ofPieces(
    2.3,
    783,
    [
      [0.05, 'typeWater'],
      [0.94, 'explosion'],
    ],
    () => {
      K.dk(0.6);
      K.gather('agua', 0.05, 0.6, { w: 'M', R: 130, n: 34 });
      K.ball('agua', 0.66, 0.94, { r: 40, grow: 0.58, tail: 16 });
      X.big(0.94, 'agua', { R: 175, n: 50, size: 20, star: 60, ring: 160, shake: 12 });
      K.rain('gota', 'agua', { w: 'all', t0: 1.1, t1: 1.8, n: 34, r: 6, slant: 0 });
      K.water(mix(236, 208, K.env(0.94, 1.8)), 'agua', K.env(0.94, 2, 0.2, 0.4), 6);
    },
  ),
  'hydro-steam': ofPieces(
    2,
    3218,
    [
      [0.1, 'typeWater'],
      [0.72, 'impact'],
    ],
    () => {
      K.dk(0.3);
      K.wash('oro', 0.14, 0.1, 1.8);
      K.tint('A', 'lucha', 0.4, 0.05, 0.7);
      K.jet('agua', { t0: 0.4, t1: 1.3, r0: 8, r1: 22, n: 50, spr: 60 });
      K.rise('bola', 'viento', { w: 'D', t0: 0.6, t1: 1.9, n: 16, r: 12, h: 130 });
      K.hit(0.72, 'agua', { R: 120, n: 22, star: 0, flash: 0.3 });
    },
  ),
  'jet-punch': ofPieces(
    1.3,
    2745,
    [
      [0.1, 'typeWater'],
      [0.4, 'punch'],
    ],
    (t, _s, _A, _D, z) => {
      K.dk(0.3);
      X.R(0.38, { in: 0.18, back: 0, arc: 0 });
      if (t > 0.15 && t < 0.55) {
        const [x, q] = K.pos('A');
        for (let i = 0; i < 18; i++) K.F(x - z * i * 9, q, 15 - i * 0.7, i / 18, 'agua');
      }
      K.strike('puno', 'aural', 0.24, 0.4, { r: 30, dist: 100 });
      K.hit(0.4, 'agua', { star: 48, n: 16, open: 1.4, R: 100 });
    },
  ),
  octazooka: ofPieces(
    1.8,
    553,
    [
      [0.1, 'typeWater'],
      [0.76, 'impact'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.4);
      K.size('A', 1.1, 0.05, 0.45);
      K.ball('oscuro', 0.4, 0.76, { r: 24, tail: 9 });
      K.hit(0.76, 'oscuro', { R: 110, n: 22, star: 0, ring: 70, shake: 7 });
      K.jet('agua', { t0: 0.42, t1: 0.8, n: 18, r1: 10 });
      K.clouds('oscuro', { w: [D.x, D.y - 30], t0: 0.8, t1: 1.7, n: 8, W: 80, H: 30, r: 13 });
    },
  ),
  'origin-pulse': ofPieces(
    2.3,
    1742,
    [
      [0.1, 'typeWater'],
      [0.95, 'explosion'],
      [1.45, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.75);
      K.wash('agua', 0.2, 0.1, 2.1);
      for (let i = 0; i < 6; i++) {
        const q = (i / 6) * TAU + t * 1.6,
          x = A.x + Math.cos(q) * 80,
          w = A.y - 40 + Math.sin(q) * 34,
          k = K.env(0.1, 1.7, 0.4, 0.2);
        K.gl('gema', x, w, 15 * k, q, 'aural');
        const T = 0.75 + i * 0.11,
          f = K.env(T, T + 0.4, 0.06, 0.2);
        if (f > 0)
          K.ln(
            [
              [x, w],
              [D.x + (i - 2.5) * 12, D.y + (rnd(i) - 0.5) * 50],
            ],
            9 * f,
            'aural',
          );
      }
      X.big(0.95, 'aural', { R: 165, star: 60 });
      K.hit(1.45, 'agua', { R: 120, n: 22, star: 0, ring: 130 });
    },
  ),
  scald: ofPieces(
    1.8,
    977,
    [
      [0.1, 'typeWater'],
      [0.7, 'impact'],
    ],
    () => {
      K.dk(0.4);
      K.jet('agua', { t0: 0.2, t1: 1.05, r1: 16, n: 46, spr: 40, arc: 16 });
      K.clouds('viento', { t0: 0.6, t1: 1.7, n: 12, W: 130, H: 90, r: 14 });
      K.hit(0.7, 'agua', { star: 0, n: 16 });
      K.tint('D', 'lucha', 0.5, 0.75, 1.5);
    },
  ),
  'snipe-shot': ofPieces(
    1.7,
    2228,
    [
      [0.1, 'typeWater'],
      [0.68, 'explosion'],
    ],
    (_t, _s, A, D, z) => {
      K.dk(0.6);
      K.icon('diana', 'aural', 0.08, 0.75, { r: 30, spin: 2 });
      K.ln(
        [
          [A.mx, A.my],
          [D.x, D.y],
        ],
        1.6,
        'aural',
        K.env(0.2, 0.62),
      );
      const f = K.env(0.62, 0.95, 0.02, 0.28);
      if (f > 0)
        K.ln(
          [
            [A.mx, A.my],
            [D.x + z * 60, D.y - 12],
          ],
          12 * f,
          'agua',
        );
      K.hit(0.68, 'aural', {
        star: 66,
        n: 10,
        ring: 90,
        a: z > 0 ? 0 : Math.PI,
        open: 0.8,
        R: 130,
        shake: 7,
        flash: 0.3,
      });
    },
  ),
  'sparkling-aria': ofPieces(
    2.1,
    1941,
    [
      [0.1, 'typeWater'],
      [0.7, 'volley'],
      [0.82, 'volley'],
      [0.94, 'volley'],
      [1.06, 'volley'],
      [1.3, 'volley'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.45);
      K.shots('nota', 'aural', {
        n: 6,
        t0: 0.15,
        gap: 0.12,
        fl: 0.55,
        r: 13,
        face: 0,
        spr: 90,
        arc: 40,
      });
      for (let i = 0; i < 16; i++) {
        const q = (i / 16) * TAU,
          R1 = 26 + 90 * soft(span(t, 0.3, 1.3));
        K.gl(
          'burbuja',
          D.x + Math.cos(q + t) * R1,
          D.y + Math.sin(q + t) * R1 * 0.7,
          12 * K.env(0.3 + i * 0.02, 1.4),
          0,
          'agua',
        );
      }
      K.hit(1.35, 'agua', { R: 120, n: 24, star: 50, ring: 120, flash: 0.3 });
    },
  ),
  'splishy-splash': ofPieces(
    2,
    2078,
    [
      [0.1, 'typeWater'],
      [0.95, 'impact'],
      [1.05, 'typeElectric'],
    ],
    (t, s, A, _D, z) => {
      K.dk(0.4);
      const u = soft(span(t, 0.15, 0.95)),
        w = K.env(0.1, 1.7, 0.2, 0.4);
      for (let i = 0; i < 14; i++) {
        const x = A.x + z * (u * 300 - i * 11);
        for (let k = 0; k < 4; k++)
          K.F(
            x,
            220 - u * 78 - k * 17 * Math.sin(Math.PI * (1 - i / 14)),
            15 * w,
            0.1 + i * 0.02,
            'agua',
            k < 2 ? 1 : 0,
          );
      }
      K.crackle(0.4, 1.6, { n: 6, R: 60 });
      s.a.y -= 30 * K.env(0.15, 1.1);
      K.hit(0.95, 'agua', { R: 110, n: 24, star: 40 });
      K.bolt(1.05, { w: 5 });
    },
  ),
  'steam-eruption': ofPieces(
    2.1,
    1530,
    [
      [0, 'charge'],
      [0.5, 'typeWater'],
      [0.68, 'explosion'],
    ],
    () => {
      K.dk(0.5);
      K.size('A', 1.12, 0.05, 0.6);
      K.beam('agua', 0.5, 1.4, { w: 18, amp: 5, over: 60 });
      K.jet('viento', { t0: 0.5, t1: 1.4, r0: 10, r1: 28, spr: 90, n: 44 });
      X.big(0.68, 'agua', { star: 0 });
      K.clouds('viento', { t0: 0.8, t1: 2, n: 14, W: 170, H: 110, r: 18 });
    },
  ),
  'surging-strikes': ofPieces(
    1.8,
    2794,
    [
      [0.1, 'typeWater'],
      [0.46, 'punch'],
      [0.7, 'punch'],
      [0.98, 'heavyBlow'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.5);
      X.R(0.42, { stay: 0.8 });
      [0.46, 0.7, 0.98].forEach((T, i) => {
        K.strike('puno', 'agua', T - 0.14, T, {
          r: 26 + i * 5,
          dist: 90,
          dy: [-16, 16, 0][i],
          hold: 0.08,
        });
        K.hit(T, 'agua', {
          w: [D.x, D.y + [-16, 16, 0][i]],
          star: 40 + i * 12,
          n: 9 + i * 7,
          R: 70 + i * 26,
          ring: 50 + i * 26,
          shake: 5 + i * 2,
        });
      });
    },
  ),
  'triple-dive': ofPieces(
    2.1,
    2944,
    [
      [0.1, 'typeWater'],
      [0.4, 'blow'],
      [0.8, 'blow'],
      [1.25, 'blow'],
    ],
    (t, s, _A, D) => {
      K.dk(0.35);
      [0.4, 0.8, 1.25].forEach((T, i) => {
        const u = span(t, T - 0.28, T),
          k = i < 2 ? 0 : 0;
        if (u > 0 && u < 1) s.a.y -= 60 * Math.sin(u * Math.PI);
        K.hit(T, 'agua', {
          w: [D.x + (i - 1) * 22, D.foot - 12],
          a: -1.57,
          open: 1.5,
          R: 80 + i * 20,
          n: 12 + i * 4,
          star: 30 + i * 8,
        });
      });
      X.R(0.4, { stay: 1.05, arc: 30 });
      K.rings('agua', { w: [D.x, D.foot - 4], t0: 0.4, n: 3, gap: 0.42, sq: 0.3 });
    },
  ),
  'water-pledge': ofPieces(
    2,
    1331,
    [
      [0.1, 'typeWater'],
      [0.82, 'explosion'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.45);
      K.hop(0.05, 0.3, 12);
      for (let i = 0; i < 5; i++) {
        const T = 0.35 + i * 0.1,
          x = mix(A.x + z * 50, D.x, i / 4),
          q = mix(A.foot, D.foot, i / 4),
          w = K.env(T, T + 0.75, 0.12, 0.3);
        for (let k = 0; k < 9; k++)
          K.F(
            x + Math.sin(t * 14 + k) * 4,
            q - k * 13 * w,
            11 * w * (1 - k * 0.06),
            0.1 + k * 0.05,
            'agua',
            i % 2,
          );
      }
      K.hit(0.82, 'agua', { a: -1.57, open: 1.4, R: 130, n: 26, star: 40 });
      K.rings('agua', { w: [D.x, D.foot - 4], t0: 0.8, n: 3, sq: 0.3, R1: 110 });
    },
  ),
  'water-shuriken': ofPieces(
    1.5,
    1667,
    [
      [0.1, 'typeWater'],
      [0.38, 'impact'],
      [0.56, 'impact'],
      [0.74, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.35);
      [0.12, 0.3, 0.48].forEach((T, i) => {
        const u = span(t, T, T + 0.26),
          x = mix(A.mx, D.x, u),
          q = mix(A.my, D.y, u) - Math.sin(u * Math.PI) * [40, -20, 10][i];
        if (u > 0 && u < 1) {
          for (let k = 0; k < 4; k++)
            K.gl(
              'gota',
              x + Math.cos(k * 1.57 + t * 30) * 12,
              q + Math.sin(k * 1.57 + t * 30) * 12,
              13,
              k * 1.57 + t * 30 + 1.57,
              'agua',
            );
        }
        K.hit(T + 0.26, 'agua', {
          w: [D.x + (i - 1) * 20, D.y + (i - 1) * 16],
          star: 32,
          n: 7,
          R: 60,
          ring: 40,
        });
      });
    },
  ),
  'water-sport': ofPieces(1.8, 1026, [[0.1, 'typeWater']], (t, _s, A) => {
    K.dk(0.15);
    K.hop(0.1, 0.35);
    K.hop(0.45, 0.7);
    const q = K.env(0.15, 1.4);
    for (let i = 0; i < 5; i++)
      for (let k = 0; k < 7; k++) {
        const u = (t * 1.6 + k / 7) % 1,
          w = (i - 2) * 0.5;
        K.gl(
          'gota',
          A.x + Math.sin(w) * 130 * u,
          A.y - 50 - 80 * Math.sin(u * Math.PI) * Math.cos(w) + 60 * u * u,
          6 * q,
          0,
          'agua',
        );
      }
    K.wash('agua', 0.14, 0.4, 1.7);
    if (t > 0.7 && t < 1.7)
      K.ln(X.arc(256, 210, 190, Math.PI, TAU, 0.8), 6 * K.env(0.7, 1.7), 'rosa', 0.6, 1);
  }),
  'water-spout': ofPieces(
    2.2,
    889,
    [
      [0.1, 'typeWater'],
      [1, 'impact'],
      [1.3, 'impact'],
      [1.6, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.5);
      const u = K.env(0.1, 1.1, 0.3, 0.2);
      for (let i = 0; i < 40; i++) {
        const w = (t * 2 + rnd(i)) % 1;
        K.F(
          A.x + (rnd(i + 9) - 0.5) * 44 * (0.6 + w),
          A.y - 40 - w * 130 * u,
          13 * u,
          w * 0.5,
          'agua',
        );
      }
      K.rain('bola', 'agua', { t0: 0.75, t1: 1.6, n: 26, r: 12, W: 210, slant: 60 });
      for (const T of [1, 1.3, 1.6])
        K.hit(T, 'agua', {
          star: 0,
          R: 100,
          n: 14,
          ring: 90,
          w: [D.x, D.foot - 14],
          a: -1.57,
          open: 2.4,
        });
    },
  ),
  'clamp:n': holding(
    [
      [0.03, 'typeWater'],
      [0.35, 'damage'],
    ],
    (t, _s, _A, D) => {
      const w = K.env(0.02, 1),
        u = 0.2 * Math.sin(Math.PI * span(t, 0.25, 0.65));
      for (const q of [-1, 1])
        K.gl('escudo', D.x + q * (28 - 40 * u), D.y, 42 * w, q * 1.57, 'aural', 1, q < 0);
      K.size('D', 0.9, 0.3, 0.75);
    },
  ),
  'hydro-cannon:2': resting('agua'),
};

export default MOVES;
