import { OwnMove } from '../frame';
import { mix, out, span } from '../maths';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';

const MOVES: Record<string, OwnMove> = {
  'bone-club': ofPieces(
    1.5,
    279,
    [
      [0.1, 'typeGround'],
      [0.54, 'punch'],
    ],
    () => {
      K.dk(0.3);
      X.R(0.5);
      K.strike('hueso', 'arena', 0.32, 0.54, { r: 34, q: -1.57, dist: 110, rot: 1.2 });
      K.hit(0.54, 'arena', { star: 54, n: 8, ring: 60, shake: 7 });
    },
  ),
  'headlong-rush': ofPieces(
    1.9,
    1910,
    [
      [0.1, 'typeGround'],
      [0.75, 'heavyBlow'],
      [1.2, 'statFallLow'],
    ],
    (_t, _s, A, _D, z) => {
      K.dk(0.5);
      K.lean(0.1, 0.7, 0.4);
      K.clouds('arena', { w: [A.x, A.foot - 6], t0: 0.15, t1: 1.1, n: 9, W: 120, H: 8, r: 13 });
      X.R(0.74, { in: 0.34, arc: 0, gap: 30, back: 24 });
      K.strike('cabeza', 'lodo', 0.55, 0.75, { r: 40, dist: 110 });
      X.big(0.75, 'lodo', { flash: 0.35, a: z > 0 ? 0 : Math.PI, open: 2 });
      X.down(2, 'metal', 1.2, 1.8, 'A');
    },
  ),
  'lands-wrath': ofPieces(
    2.1,
    1300,
    [
      [0.05, 'typeGround'],
      [0.92, 'explosion'],
    ],
    (t, _s, A, D) => {
      K.dk(0.5);
      K.aura('cura', { t0: 0.05, t1: 0.9 });
      for (let i = 0; i < 11; i++) {
        const T = 0.4 + i * 0.05,
          x = mix(A.x, D.x, i / 9),
          q = mix(A.foot, D.foot, i / 9),
          u = out(span(t, T, T + 0.1)) * (1 - span(t, T + 0.55, T + 0.75));
        K.gl(
          'cristal',
          x,
          q - 24 * u,
          30 * u,
          i % 2 ? 0.25 : -0.25,
          i % 2 ? 'cura' : 'lodo',
          1,
          i % 2,
        );
      }
      X.big(0.92, 'lodo', { a: -1.57, open: 2, flash: 0.3 });
    },
  ),
  magnitude: ofPieces(
    2,
    416,
    [
      [0.1, 'typeGround'],
      [0.3, 'quake'],
      [0.6, 'impact'],
      [0.95, 'impact'],
      [1.25, 'impact'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.35);
      K.quake(0.15, 1.7, 3 + 9 * K.env(0.3, 1.5, 0.5, 0.5));
      K.cracks('lodo', 0.3, 1.8, { w: 'C', n: 9, L: 220 });
      for (let i = 0; i < 7; i++)
        K.gl(
          'bola',
          D.x - 60 + i * 20,
          26,
          7 * K.env(0.2 + i * 0.07, 1.6, 0.06, 0.2),
          0,
          (['cura', 'cura', 'oro', 'oro', 'lucha', 'lucha', 'rojo'] as const)[i],
        );
      for (const T of [0.6, 0.95, 1.25])
        K.hit(T, 'lodo', {
          w: [D.x, D.foot - 6],
          n: 6,
          star: 0,
          ring: 0,
          sp: 10,
          a: -1.57,
          open: 2,
        });
    },
  ),
  'mud-bomb': ofPieces(
    1.7,
    659,
    [
      [0.1, 'typeGround'],
      [0.72, 'impact'],
    ],
    () => {
      K.dk(0.35);
      K.ball('lodo', 0.35, 0.72, { r: 22, arc: 60, k: 'piedra', tail: 6 });
      K.hit(0.72, 'lodo', { R: 120, n: 30, size: 14, star: 0, ring: 70, shake: 7 });
      K.clouds('lodo', { t0: 0.74, t1: 1.6, n: 8, r: 14 });
      K.tint('D', 'lodo', 0.5, 0.75, 1.6);
    },
  ),
  'mud-sport': ofPieces(1.8, 553, [[0.1, 'typeGround']], (_t, _s, A) => {
    K.dk(0.2);
    K.hop(0.1, 0.35, 14);
    K.hop(0.4, 0.65, 14);
    for (const T of [0.35, 0.65]) {
      K.burst(T, A.x, A.foot - 6, { n: 16, R: 90, size: 11, ang: -1.57, open: 2.4, p: 'lodo' });
    }
    K.rain('bola', 'lodo', { w: 'all', t0: 0.7, t1: 1.4, n: 26, r: 6, slant: 0 });
    K.wash('lodo', 0.16, 0.7, 1.7);
  }),
  'precipice-blades': ofPieces(
    2.2,
    1592,
    [
      [0.1, 'typeGround'],
      [0.45, 'quake'],
      [0.72, 'explosion'],
    ],
    () => {
      K.dk(0.7);
      K.wash('lucha', 0.16, 0.1, 2);
      K.quake(0.2, 1.5, 5);
      K.spikes('cristal', 'rojo', { t0: 0.5, n: 9, h: 74, W: 180, len: 1.1, gap: 0.05 });
      K.spikes('cristal', 'lodo', { t0: 0.62, n: 7, h: 50, W: 140, len: 1 });
      X.big(0.72, 'rojo', { a: -1.57, open: 1.6, R: 160 });
      K.cracks('lucha', 0.45, 1.9, { L: 140 });
    },
  ),
  rototiller: ofPieces(
    1.8,
    858,
    [
      [0.1, 'typeGround'],
      [0.95, 'statRiseHigh'],
    ],
    (t) => {
      K.dk(0.15);
      for (const [w, T] of [
        ['A', 0.15],
        ['D', 0.3],
      ] as const) {
        const [x, q] = K.foot(w);
        for (let i = 0; i < 9; i++) {
          const u = span(t, T + i * 0.04, T + 0.4 + i * 0.04);
          if (u > 0 && u < 1)
            K.gl('piedra', x + (i - 4) * 20, q - Math.sin(u * Math.PI) * 34, 9, u * 6, 'lodo');
        }
        K.spikes('hoja', 'planta', { w, t0: T + 0.5, n: 7, h: 22, len: 0.7 });
      }
      X.up(2, 'cura', 0.95, 1.7);
    },
  ),
  'sandsear-storm': ofPieces(
    2.2,
    2078,
    [
      [0.1, 'typeGround'],
      [0.75, 'impact'],
      [1.3, 'impact'],
    ],
    () => {
      K.dk(0.5);
      K.wash('oro', 0.14, 0.1, 2);
      K.tornado('arena', { t0: 0.15, t1: 2, R0: 30, R1: 90, h: 1.6, turns: 4 });
      K.tornado('n', { t0: 0.35, t1: 1.8, R0: 16, R1: 48, h: 1.3, n: 34 });
      K.hit(0.75, 'arena', { star: 0, ring: 110, n: 12 });
      X.fh(1.3, 90);
    },
  ),
  'scorching-sands': ofPieces(
    1.9,
    1835,
    [
      [0.1, 'typeGround'],
      [0.75, 'impact'],
      [1.1, 'impact'],
    ],
    () => {
      K.dk(0.4);
      K.wash('oro', 0.12, 0.1, 1.7);
      K.jet('arena', { t0: 0.2, t1: 1.1, r1: 17, spr: 70, n: 46 });
      K.jet('n', { t0: 0.25, t1: 1.05, r1: 9, spr: 50, n: 22 });
      K.hit(0.75, 'arena', { R: 100, n: 20, star: 0 });
      X.fh(1.1, 70);
    },
  ),
  'shore-up': ofPieces(
    1.9,
    1481,
    [
      [0.05, 'typeGround'],
      [0.8, 'healing'],
    ],
    (_t, _s, A) => {
      K.dk(0.2);
      K.orbit('bola', 'arena', {
        n: 22,
        R: 84,
        r: 5,
        spd: 6,
        t0: 0.05,
        t1: 1.1,
        close: 1,
        sq: 0.5,
      });
      for (let i = 0; i < 5; i++)
        K.pf(A.x + (i - 2) * 24, A.foot - 4, 16 * K.env(0.5, 1.7), 1, 'arena', i % 2);
      K.heal(0.8, 1.85);
    },
  ),
  'thousand-arrows': ofPieces(
    2.2,
    1150,
    [
      [0.1, 'typeGround'],
      [0.5, 'volley'],
      [0.62, 'volley'],
      [0.95, 'impact'],
      [1.25, 'impact'],
      [1.6, 'impact'],
    ],
    (_t, _s, A, _D, z) => {
      K.dk(0.5);
      K.shots('flecha', 'cura', {
        w: 'A',
        to: [A.x + z * 60, -40],
        n: 10,
        t0: 0.1,
        gap: 0.03,
        fl: 0.4,
        spr: 140,
        r: 13,
        arc: 0,
        pop: 0,
      });
      K.rain('flecha', 'cura', {
        t0: 0.6,
        t1: 1.6,
        n: 30,
        r: 13,
        W: 170,
        slant: 30,
        fl: 0.3,
        q: Math.PI,
      });
      for (const T of [0.95, 1.25, 1.6])
        K.hit(T, 'cura', { star: 34, n: 6, ring: 60, a: -1.57, open: 2 });
    },
  ),
  'thousand-waves': ofPieces(
    2.1,
    1256,
    [
      [0.1, 'typeGround'],
      [0.85, 'impact'],
      [1.25, 'impact'],
    ],
    (t, s, A, D) => {
      K.dk(0.45);
      K.hop(0.05, 0.35, 16);
      K.quake(0.35, 1.6, 5);
      for (let i = 0; i < 6; i++) {
        const u = span(t, 0.35 + i * 0.12, 1 + i * 0.12);
        if (u > 0 && u < 1)
          s.back.ring.push([A.x, A.foot - 6, 20 + 420 * u, 0.26, 1 - u, i % 2 ? 'cura' : 'lodo']);
      }
      K.hit(0.85, 'cura', { w: [D.x, D.foot - 10], a: -1.57, open: 2, R: 90, n: 16, star: 0 });
      K.hit(1.25, 'lodo', { star: 40, n: 10 });
      K.icon('eslabon', 'cura', 1.2, 1.95, { r: 16, dy: 34 });
    },
  ),
};

export default MOVES;
