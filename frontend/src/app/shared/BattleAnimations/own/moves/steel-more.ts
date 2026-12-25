import type { OwnMove } from '../frame';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';
import { part } from './turns';

export default {
  'anchor-shot': ofPieces(
    1.8,
    1711,
    [
      [0.1, 'typeSteel'],
      [0.68, 'explosion'],
    ],
    (t, _s, A, D) => {
      K.dk(0.45);
      const u = inn(span(t, 0.25, 0.68)),
        w = 1 - span(t, 1.4, 1.65),
        x = mix(A.x, D.x, u),
        q = mix(A.y, D.y, u);
      if (t > 0.15) {
        for (let i = 0; i < 11; i++)
          K.gl(
            'eslabon',
            mix(A.x, x, i / 11),
            mix(A.y, q, i / 11) + Math.sin((i / 11) * Math.PI) * 24 * (1 - u),
            9 * w,
            K.ang(),
            'metal',
          );
        K.ln(
          [
            [x, q - 34],
            [x, q + 22],
          ],
          8 * w,
          'metal',
        );
        K.ln(X.arc(x, q + 2, 26, 0.3, Math.PI - 0.3), 8 * w, 'metal');
        K.gl('cadena', x, q - 38, 9 * w, 0, 'metal');
      }
      K.hit(0.68, 'metal', { star: 60, n: 6, ring: 80, sp: 18, shake: 9 });
      K.size('D', 0.92, 0.7, 1.4);
    },
  ),
  autotomize: ofPieces(
    1.7,
    995,
    [
      [0.1, 'typeSteel'],
      [0.85, 'statRiseHigh'],
    ],
    (t, s, A) => {
      K.dk(0.3);
      K.hit(0.25, 'metal', { w: 'A', n: 0, star: 40, ring: 60, push: 0 });
      for (let i = 0; i < 10; i++) {
        const q = (i / 10) * TAU,
          u = span(t, 0.25, 0.95);
        if (u > 0 && u < 1)
          K.gl(
            'hexa',
            A.x + Math.cos(q) * (40 + 80 * u),
            A.y + Math.sin(q) * 60 * (1 + u) + 60 * u * u,
            13 * (1 - u),
            u * 7,
            'metal',
          );
      }
      s.a.y -= 12 * K.env(0.5, 1.5);
      K.ghosts(0.6, 1.4, 3, 16, 'metal');
      X.up(2, 'aural', 0.85, 1.62);
    },
  ),
  'behemoth-bash': ofPieces(
    2.2,
    2321,
    [
      [0.05, 'typeSteel'],
      [0.95, 'heavyBlow'],
    ],
    (_t, _s, _A, _D, z) => {
      K.dk(0.75);
      const [x, k] = K.pos('A');
      K.gl('escudo', x + z * 46, k, 70 * K.env(0.05, 1.25, 0.4, 0.2), 0, 'rojo');
      K.gather('rojo', 0.05, 0.6, { w: 'A', R: 120 });
      K.lz([x + z * 46, k], 'rojo', 170, K.env(0.05, 1.2));
      X.R(0.94, { in: 0.28, gap: 80, stay: 0.4, arc: 0 });
      X.big(0.95, 'rojo', { R: 170, n: 18, star: 96, shake: 14, push: 26 });
      K.rings('oro', { w: 'D', t0: 0.97, n: 3, R1: 130 });
    },
  ),
  'behemoth-blade': ofPieces(
    2.2,
    2215,
    [
      [0.05, 'typeSteel'],
      [0.96, 'cut'],
    ],
    (_t, _s, A, _D, z) => {
      K.dk(0.75);
      const q = K.env(0.05, 0.95, 0.4, 0.06),
        [x, k] = K.pos('A');
      K.gl('espada', x + z * 20, k - 84, 74 * q, 0, 'oro');
      K.lz([x, k - 80], 'oro', 170, q);
      K.gather('oro', 0.05, 0.6, { w: [A.x, A.y - 80], R: 110 });
      X.R(0.92, { in: 0.24, stay: 0.4 });
      K.cuts('oro', { t0: 0.9, q: 1.2, L: 150, w: 38, c: 20, len: 0.55 });
      K.cuts('luz', { t0: 0.94, q: 1.2, L: 120, w: 12, c: 20 });
      X.big(0.96, 'oro', { R: 170, n: 16, star: 90 });
    },
  ),
  'doom-desire': ofPieces(2.2, 478, [[0.1, 'typeSteel']], (t, s, A) => {
    K.dk(0.7);
    K.hop(0.05, 0.3, 10);
    K.gather('oro', 0.1, 0.7, { R: 100 });
    const u = out(span(t, 0.6, 1.2));
    if (t > 0.6) {
      K.gl('estrella', A.x, A.y - 60 - 160 * u, 22, t * 6, 'oro', 1 - span(t, 1.1, 1.3));
      K.ln(
        [
          [A.x, A.y - 60],
          [A.x, A.y - 60 - 160 * u],
        ],
        9 * (1 - span(t, 1.1, 1.5)),
        'metal',
        0.8,
        1,
      );
    }
    K.rings('oro', { t0: 0.6, n: 2 });
    for (let i = 0; i < 6; i++)
      K.gl(
        'brillo',
        ((60 + i * 80) * s.w) / 512,
        ((30 + (i % 3) * 18) * s.h) / 238,
        9 * K.env(1.1 + i * 0.06, 2.1),
        0,
        i % 2 ? 'oro' : 'metal',
      );
  }),
  'double-iron-bash': ofPieces(
    1.9,
    2140,
    [
      [0.1, 'typeSteel'],
      [0.5, 'punch'],
      [0.86, 'heavyBlow'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.45);
      X.R(0.4, { stay: 0.85 });
      for (const [T, y0, k] of [
        [0.5, -16, 1],
        [0.86, 14, -1],
      ]) {
        K.strike('puno', 'metal', T - 0.18, T, { r: 36, dy: y0, dist: 120, hold: 0.12 });
        K.hit(T, 'metal', {
          w: [D.x, D.y + y0],
          star: k > 0 ? 50 : 72,
          n: 6,
          sp: 20,
          ring: 80,
          shake: k > 0 ? 7 : 11,
          flash: k > 0 ? 0 : 0.3,
        });
      }
      K.crackle(0.5, 1.2, { n: 4 });
    },
  ),
  'gear-grind': ofPieces(
    1.7,
    1269,
    [
      [0.1, 'typeSteel'],
      [0.6, 'impact'],
      [0.85, 'impact'],
      [1.08, 'impact'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.4);
      for (const k of [-1, 1]) {
        const u = inn(span(t, 0.15, 0.58)),
          x = D.x + k * mix(170, 30, u),
          a1 = t * 16 * k,
          q = K.env(0.1, 1.3);
        K.gl('cadena', x, D.y, 34 * q, 0, 'metal');
        for (let n = 0; n < 9; n++) {
          const w = (n / 9) * TAU + a1;
          K.ln(
            [
              [x + Math.cos(w) * 29, D.y + Math.sin(w) * 29],
              [x + Math.cos(w) * 42, D.y + Math.sin(w) * 42],
            ],
            6 * q,
            'metal',
          );
        }
      }
      for (const T of [0.6, 0.85, 1.08]) {
        K.hit(T, 'metal', { star: 36, n: 0, sp: 18, ring: 50, shake: 6 });
        K.sparks(T, D.x, D.y, { n: 12, R: 70, c: 'oro', seed: T * 9 });
      }
    },
  ),
  'gear-up': ofPieces(
    1.6,
    1450,
    [
      [0.1, 'typeSteel'],
      [0.7, 'statRiseHigh'],
    ],
    (t, _s, A) => {
      K.dk(0.25);
      for (const k of [-1, 1]) {
        const x = A.x + k * 46,
          q = K.env(0.08, 1.4),
          a1 = t * 8 * k;
        K.gl('cadena', x, A.y - 30, 18 * q, 0, 'metal');
        for (let n = 0; n < 8; n++) {
          const w = (n / 8) * TAU + a1;
          K.ln(
            [
              [x + Math.cos(w) * 15, A.y - 30 + Math.sin(w) * 15],
              [x + Math.cos(w) * 23, A.y - 30 + Math.sin(w) * 23],
            ],
            4.5 * q,
            'metal',
          );
        }
      }
      K.aura('metal', { t0: 0.3, t1: 1.5, n: 20 });
      X.up(2, 'rojo', 0.7, 1.52);
    },
  ),
  'gigaton-hammer': ofPieces(
    2.3,
    3174,
    [
      [0.1, 'typeSteel'],
      [1.04, 'quake'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.65);
      const u = out(span(t, 0.1, 0.7)),
        f = inn(span(t, 0.8, 1.03)),
        w = K.env(0.1, 1.7, 0.3, 0.3);
      X.R(0.72, { in: 0.5, stay: 0.9, gap: 90, arc: 20 });
      const x = mix(D.x - z * 110, D.x, f),
        q = mix(((20 - 10 * u) * s.h) / 238, D.foot - 40, f);
      K.ln(
        [
          [D.x - z * 96, D.y + 30],
          [x, q],
        ],
        10 * w,
        'lodo',
      );
      K.gl('tambor', x, q, 62 * w, 1.57, 'metal');
      for (const k of [-1, 1])
        K.ln(
          [
            [x + k * 32 * w, q - 48 * w],
            [x + k * 32 * w, q + 48 * w],
          ],
          7 * w,
          'rosa',
        );
      K.hit(1.04, 'rosa', {
        a: -1.57,
        open: 2.8,
        R: 180,
        n: 26,
        star: 110,
        ring: 180,
        flash: 0.8,
        shake: 15,
      });
      s.d.s *= 1 - 0.4 * K.env(1.03, 1.7, 0.04, 0.3);
      K.cracks('roca', 1.04, 2.1, { L: 160, n: 9 });
    },
  ),
  'hard-press': ofPieces(
    1.8,
    3324,
    [
      [0.1, 'typeSteel'],
      [0.72, 'explosion'],
    ],
    (t, s, _A, D) => {
      K.dk(0.45);
      const u = inn(span(t, 0.3, 0.72)),
        w = K.env(0.1, 1.5);
      for (const k of [-1, 1])
        for (let i = 0; i < 3; i++)
          K.gl(
            'hexa',
            D.x + k * mix(150, 44, u),
            D.y + (i - 1) * 34,
            22 * w,
            0.52,
            'metal',
            1,
            k < 0,
          );
      s.d.s *= 1 - 0.22 * K.env(0.7, 1.3, 0.06, 0.25);
      K.hit(0.72, 'metal', { star: 58, n: 0, ring: 80, sp: 20, shake: 10 });
      K.quake(0.72, 1.25, 4);
      K.blink(0.9, 1.25, 4);
    },
  ),
  'kings-shield': ofPieces(1.8, 1468, [[0.1, 'typeSteel']], (_t, _s, A, _D, z) => {
    K.dk(0.45);
    K.icon('escudo', 'oro', 0.1, 1.62, { w: 'A', r: 50, dx: z * 32, dy: 0 });
    K.icon('espada', 'metal', 0.22, 1.6, { w: 'A', r: 26, dx: z * 32, dy: -4 });
    K.rings('oro', { w: [A.x + z * 32, A.y], t0: 0.3, n: 3 });
    K.lz('A', 'oro', 130, K.env(0.1, 1.6));
  }),
  'magnet-bomb': ofPieces(
    1.8,
    889,
    [
      [0.1, 'typeSteel'],
      [0.7, 'volley'],
      [0.88, 'volley'],
      [1.06, 'volley'],
      [1.12, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.4);
      for (let i = 0; i < 5; i++) {
        const u = inn(span(t, 0.15 + i * 0.09, 0.7 + i * 0.09)),
          q = (i / 5) * TAU;
        if (t > 0.1 + i * 0.09 && u < 1)
          K.gl(
            'bola',
            mix(A.mx, D.x, u) + Math.cos(q + u * 7) * 50 * Math.sin(u * Math.PI),
            mix(A.my, D.y, u) + Math.sin(q + u * 7) * 50 * Math.sin(u * Math.PI),
            12,
            0,
            i % 2 ? 'rojo' : 'metal',
          );
        K.hit(0.7 + i * 0.09, 'metal', {
          w: [D.x + Math.cos(q) * 18, D.y + Math.sin(q) * 18],
          n: 5,
          star: 26,
          ring: 40,
          push: 4,
        });
      }
      X.fh(1.12, 90);
    },
  ),
  'make-it-rain': ofPieces(
    2.1,
    2975,
    [
      [0.05, 'typeSteel'],
      [0.45, 'volley'],
      [0.85, 'impact'],
      [1.15, 'impact'],
      [1.5, 'impact'],
    ],
    (_t, _s, A, _D, z) => {
      K.dk(0.5);
      K.shots('bola', 'oro', {
        w: 'A',
        to: [A.x + z * 40, -40],
        n: 12,
        t0: 0.05,
        gap: 0.025,
        fl: 0.4,
        spr: 120,
        r: 10,
        arc: 0,
        pop: 0,
      });
      K.rain('bola', 'oro', {
        t0: 0.5,
        t1: 1.6,
        n: 44,
        r: 11,
        W: 190,
        slant: 20,
        fl: 0.28,
        spin: 6,
      });
      for (const T of [0.85, 1.15, 1.5])
        K.hit(T, 'oro', { star: 38, n: 0, sp: 16, ring: 70, shake: 5 });
      X.down(1, 'rosa', 1.55, 2.05, 'A');
    },
  ),
  'metal-burst': ofPieces(
    1.9,
    615,
    [
      [0.1, 'typeSteel'],
      [0.82, 'impact'],
    ],
    (t, _s, A) => {
      K.dk(0.55);
      K.blinkA(0.05, 0.3);
      K.tint('A', 'metal', 0.8, 0.1, 1, 3);
      K.gather('metal', 0.1, 0.6, { k: 'gema', R: 80, r: 6, n: 14 });
      for (let i = 0; i < 16; i++) {
        const q = (i / 16) * TAU,
          u = out(span(t, 0.62, 1.05));
        if (t > 0.62 && t < 1.2)
          K.gl(
            'pua',
            A.x + Math.cos(q) * 240 * u,
            A.y + Math.sin(q) * 150 * u,
            15 * (1 - span(t, 0.95, 1.2)),
            q + 1.57,
            'metal',
          );
      }
      K.hit(0.82, 'metal', { R: 115, star: 66, n: 12, sp: 24, ring: 110, flash: 0.35, shake: 8 });
    },
  ),
  'mirror-shot': ofPieces(
    1.7,
    752,
    [
      [0.1, 'typeSteel'],
      [0.7, 'impact'],
      [1.05, 'statFall'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.45);
      const q = K.env(0.05, 0.85, 0.15, 0.1);
      K.gl('cadena', A.x + z * 44, A.y - 10, 24 * q, 0, 'metal');
      K.gl('brillo', A.x + z * 44, A.y - 10, 22 * q * Math.abs(Math.sin(t * 9)), t * 3, 'luz');
      const f = K.env(0.5, 1.05, 0.05, 0.2);
      if (f > 0) {
        K.ln(
          [
            [A.x + z * 44, A.y - 10],
            [mix(A.x, D.x, 0.55), (24 * s.h) / 238],
            [D.x, D.y],
          ],
          9 * f,
          'luz',
        );
      }
      K.hit(0.7, 'metal', { star: 54, n: 6, ring: 80, flash: 0.4 });
      X.down(1, 'luz', 1.05, 1.65);
    },
  ),
  shelter: ofPieces(
    1.7,
    2546,
    [
      [0.1, 'typeSteel'],
      [0.85, 'statRiseHigh'],
    ],
    (t, _s, A) => {
      K.dk(0.35);
      K.size('A', 0.82, 0.15, 1.5);
      for (let i = 0; i < 4; i++)
        K.ln(
          X.arc(
            A.x,
            A.foot - 4,
            72 - i * 9,
            Math.PI,
            Math.PI + Math.PI * out(span(t, 0.1 + i * 0.07, 0.45 + i * 0.07)),
            1.35,
          ),
          9 * (1 - span(t, 1.35, 1.55)),
          i % 2 ? 'metal' : 'roca',
          1,
          i > 1,
        );
      K.rings('metal', { t0: 0.6, n: 2 });
      X.up(2, 'aural', 0.85, 1.62);
    },
  ),
  'shift-gear': ofPieces(
    1.8,
    1132,
    [
      [0.1, 'typeSteel'],
      [0.95, 'statRiseHigh'],
    ],
    (t, _s, A) => {
      K.dk(0.35);
      [
        [0, 0, 26, 1],
        [38, -20, 17, -1.5],
        [-34, -24, 15, -1.7],
      ].forEach(([x, k, r1, d], i) => {
        const q = K.env(0.05 + i * 0.06, 1.6),
          a1 = t * (t < 0.7 ? 3 : 11) * d;
        K.gl('cadena', A.x + x, A.y - 62 + k, r1 * q, 0, 'metal');
        for (let n = 0; n < 8; n++) {
          const w = (n / 8) * TAU + a1;
          K.ln(
            [
              [A.x + x + Math.cos(w) * r1 * 0.85, A.y - 62 + k + Math.sin(w) * r1 * 0.85],
              [A.x + x + Math.cos(w) * r1 * 1.25, A.y - 62 + k + Math.sin(w) * r1 * 1.25],
            ],
            4.5 * q,
            'metal',
          );
        }
      });
      K.sparks(0.7, A.x + 20, A.y - 72, { n: 14, R: 60, c: 'oro' });
      X.up(2, 'aural', 0.95, 1.7);
    },
  ),
  'spin-out': ofPieces(
    1.9,
    2714,
    [
      [0.1, 'typeSteel'],
      [0.55, 'heavyBlow'],
      [0.78, 'heavyBlow'],
      [1.02, 'heavyBlow'],
      [1.3, 'statFallLow'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.4);
      X.R(0.5, { stay: 0.75, arc: 0, in: 0.32 });
      s.a.rot = z * TAU * 5 * soft(span(t, 0.12, 1.3));
      const [x] = K.pos('A'),
        q = K.foot('A')[1] - 6;
      for (let i = 0; i < 24; i++) {
        const w = (i / 24) * TAU + t * 24;
        K.F(
          x + Math.cos(w) * 58,
          q + Math.sin(w) * 15,
          10 * K.env(0.2, 1.3),
          0.1 + 0.3 * (i % 3),
          i % 3 ? 'n' : 'metal',
          Math.sin(w) < 0 ? 1 : 0,
        );
      }
      for (const T of [0.55, 0.78, 1.02])
        K.hit(T, 'metal', { star: 44, n: 4, sp: 16, ring: 60, shake: 7 });
      K.clouds('oscuro', { w: [D.x, D.foot], t0: 0.5, t1: 1.7, n: 7, H: 6, r: 11 });
      X.down(2, 'aural', 1.3, 1.85, 'A');
    },
  ),
  'steel-beam': ofPieces(
    2.2,
    2365,
    [
      [0, 'charge'],
      [0.65, 'typeSteel'],
      [0.82, 'explosion'],
    ],
    () => {
      K.dk(0.7);
      K.gather('metal', 0.05, 0.65, { w: 'M', R: 120, k: 'gema', r: 5 });
      K.beam('metal', 0.65, 1.5, { w: 24, over: 120, amp: 2 });
      K.beam('rojo', 0.7, 1.45, { w: 8, over: 120, amp: 6, wave: 14 });
      K.quake(0.65, 1.5, 6);
      X.big(0.82, 'metal', { star: 60 });
      X.recoil(1.6, 'luz');
    },
  ),
  'steel-roller': ofPieces(
    2,
    2564,
    [
      [0.1, 'typeSteel'],
      [0.92, 'explosion'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.45);
      const u = span(t, 0.2, 1.15),
        x = mix(A.x - z * 40, D.x + z * 60, u),
        q = mix(A.foot - 34, D.foot - 34, u),
        w = K.env(0.1, 1.3);
      K.gl('cadena', x, q, 40 * w, 0, 'metal');
      for (let i = 0; i < 10; i++) {
        const Q = (i / 10) * TAU + u * 14 * z;
        K.gl('pua', x + Math.cos(Q) * 42, q + Math.sin(Q) * 42, 10 * w, Q + 1.57, 'metal');
      }
      K.clouds('arena', {
        w: [mix(A.x, D.x, 0.5), (200 * s.h) / 238],
        t0: 0.3,
        t1: 1.6,
        n: 10,
        W: 280,
        H: 30,
        r: 12,
      });
      K.hit(0.92, 'metal', { R: 120, star: 64, n: 12, ring: 90, shake: 11 });
      s.d.s *= 1 - 0.24 * K.env(0.92, 1.3, 0.05, 0.2);
    },
  ),
  'steel-wing': ofPieces(
    1.7,
    310,
    [
      [0.1, 'typeSteel'],
      [0.64, 'cut'],
    ],
    () => {
      K.dk(0.35);
      const q = K.env(0.05, 1.1);
      for (const k of [-1, 1])
        K.gl('ala', K.pos('A')[0] + k * 50, K.pos('A')[1] - 12, 32 * q, k * 0.3, 'metal', 1, 1, k);
      X.R(0.62, { in: 0.3, arc: 20 });
      K.cuts('metal', { t0: 0.6, q: 0.3, L: 96, w: 18, c: 22 });
      K.hit(0.64, 'metal', { star: 56, n: 4, sp: 18, ring: 80, shake: 7 });
    },
  ),
  'sunsteel-strike': ofPieces(
    2.3,
    1972,
    [
      [0.1, 'typeSteel'],
      [0.98, 'explosion'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.85);
      const u = out(span(t, 0.08, 0.5)),
        f = inn(span(t, 0.68, 0.98)),
        k = soft(span(t, 1.4, 1.85));
      s.a.y = (-120 * u * (1 - f) + (D.foot - A.foot) * f) * (1 - k);
      s.a.x = z * (Math.abs(D.x - A.x) - 14) * f * (1 - k);
      const [x, q] = K.pos('A');
      s.front.sun.push([x, q, 56 * K.env(0.15, 1.05, 0.35, 0.06), 0.9, t * 2]);
      K.lz([x, q], 'oro', 230, K.env(0.15, 1.2));
      if (f > 0 && f < 1)
        for (let i = 0; i < 20; i++) K.F(x - z * i * 12, q - i * 5, 32 - i * 1.4, i / 20, 'w');
      X.big(0.98, 'oro', { R: 185, star: 110, ring: 185, flash: 0.9, shake: 14 });
    },
  ),
  'tachyon-cutter': ofPieces(
    1.6,
    3311,
    [
      [0.1, 'typeSteel'],
      [0.48, 'cut'],
      [0.72, 'cut'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.6);
      [
        [0.2, 0.5],
        [0.44, 2.6],
      ].forEach(([T, Q], i) => {
        const u = span(t, T, T + 0.26);
        if (u > 0 && u < 1)
          for (let k = 0; k < 4; k++) {
            const f = u - k * 0.07;
            if (f > 0)
              K.ln(
                X.arc(
                  mix(A.mx, D.x, f),
                  mix(A.my, D.y, f),
                  30,
                  Q - 1.1 + (z > 0 ? 0 : Math.PI) - Q,
                  Q + 1.1 + (z > 0 ? 0 : Math.PI) - Q,
                ),
                9 - k * 2,
                i ? 'aural' : 'metal',
                1 - k * 0.2,
              );
          }
        K.cuts(i ? 'aural' : 'metal', { t0: T + 0.24, q: Q, L: 90, w: 15, c: 0 });
        K.hit(T + 0.28, i ? 'aural' : 'metal', { star: 46, n: 0, sp: 20, ring: 70 });
      });
    },
  ),
  'doom-desire:hit': part(
    2,
    [
      [0.05, 'typeSteel'],
      [0.35, 'volley'],
      [0.51, 'volley'],
      [0.67, 'volley'],
      [0.95, 'explosion'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.75);
      for (let i = 0; i < 6; i++) {
        const T = 0.35 + i * 0.08,
          f = K.env(T, T + 0.4, 0.03, 0.3),
          x = D.x + (rnd(i) - 0.5) * 120;
        if (f > 0)
          K.ln(
            [
              [x, -20],
              [x, D.foot],
            ],
            13 * f,
            i % 2 ? 'oro' : 'metal',
          );
        K.hit(T, 'metal', {
          w: [x, D.foot - 8],
          n: 3,
          a: -1.57,
          open: 2,
          star: 26,
          ring: 30,
          push: 2,
        });
      }
      K.hit(0.95, 'oro', { R: 150, star: 84, n: 24, ring: 140, flash: 0.6, shake: 11 });
    },
  ),
} satisfies Record<string, OwnMove>;
