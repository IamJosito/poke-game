import { OwnMove } from '../frame';
import { go } from '../kit';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';
import { holding, part, resting, unleashed } from './turns';

const MOVES: Record<string, OwnMove> = {
  'armor-cannon': ofPieces(
    2.1,
    3386,
    [
      [0.1, 'typeFire'],
      [0.8, 'impact'],
      [0.92, 'explosion'],
      [1.4, 'statFallLow'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.6);
      K.icon('escudo', 'lucha', 0.05, 0.55, { w: 'A', r: 38 });
      [
        [-1, 0.5],
        [1, 0.5],
        [0, 0.62],
      ].forEach(([k, T], i) => {
        const u = inn(span(t, T, T + 0.3));
        if (u > 0 && u < 1) {
          const x = mix(A.x + k * 34, D.x, u),
            q = mix(A.y - 20, D.y + k * 10, u) - Math.sin(u * Math.PI) * 20 * k;
          for (let n = 0; n < 11; n++) K.F(x - z * n * 7, q, 17 - n, n / 11);
          K.gl('escudo', x, q, 20, z * 1.57, 'lucha');
        }
      });
      X.fh(0.8, 90);
      X.fh(0.92, 155, { flash: 0.5, star: 84, shake: 10 });
      X.down(2, 'metal', 1.4, 2.05, 'A');
    },
  ),
  'bitter-blade': ofPieces(
    2,
    3523,
    [
      [0.1, 'typeFire'],
      [0.66, 'cut'],
      [1.35, 'healing'],
    ],
    () => {
      K.dk(0.6);
      X.R(0.7);
      K.cuts('rojo', { t0: 0.66, q: 0.7, L: 110, w: 26, c: 26, len: 0.5 });
      K.cuts('sombra', { t0: 0.74, q: 0.7, L: 84, w: 12, c: 26 });
      X.fh(0.75, 115, { p: 'v', flash: 0.3, shake: 8 });
      K.drain('v', { n: 12, t0: 0.95, t1: 1.35, r: 9 });
      K.heal(1.35, 1.95);
    },
  ),
  'blast-burn': ofPieces(
    2.3,
    584,
    [
      [0.05, 'typeFire'],
      [1.05, 'quake'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.7);
      K.aura('n', { t0: 0.05, t1: 0.9, size: 18, n: 40 });
      for (let k = 0; k < 3; k++) {
        const u = out(span(t, 0.5 + k * 0.12, 1 + k * 0.12));
        if (u > 0 && u < 1)
          for (let i = 0; i < 26; i++) {
            const q = (i / 26) * TAU;
            K.F(
              D.x + Math.cos(q) * mix(190, 20, u),
              D.foot - 6 + Math.sin(q) * mix(60, 8, u),
              16,
              0.1 + u * 0.3,
              'n',
              Math.sin(q) < 0 ? 1 : 0,
            );
          }
      }
      X.fh(1.05, 175, { flash: 0.7, star: 96, shake: 13 });
      K.flames(D.x, D.foot, 170, 190, 50, 18, K.env(1.05, 2.1, 0.06, 0.5), 3);
      K.cracks('lucha', 1.05, 2, { L: 150 });
    },
  ),
  'blazing-torque': ofPieces(
    1.9,
    3722,
    [
      [0.1, 'typeFire'],
      [0.72, 'heavyBlow'],
    ],
    (t, _s, _A, _D, z) => {
      K.dk(0.4);
      K.sway(0.05, 0.35, 3, 60);
      X.R(0.7, { in: 0.27, arc: 0 });
      if (t < 1.15)
        for (const q of [-1, 1]) {
          const x = K.pos('A')[0] + q * 30,
            w = K.foot('A')[1] - 8;
          K.gl('cadena', x, w, 15 * K.env(0.05, 1.15), t * 26 * z, 'oscuro');
          for (let i = 0; i < 6; i++)
            K.F(x - z * i * 9, w - i * 3, (12 - i * 1.6) * K.env(0.1, 1.1), i / 6);
        }
      X.fh(0.72, 125, { shake: 9, star: 64 });
    },
  ),
  'blue-flare': ofPieces(
    2.2,
    1406,
    [
      [0.05, 'typeFire'],
      [1, 'explosion'],
    ],
    (t, _s, A, D) => {
      K.dk(0.75);
      K.wash('aural', 0.18, 0.1, 2);
      K.gather('aural', 0.05, 0.6, { w: 'M', R: 110 });
      for (let i = 0; i < 46; i++) {
        const u = (t - 0.5 - i * 0.016) / 0.5;
        if (u > 0 && u < 1)
          K.F(
            mix(A.mx, D.x, u),
            mix(A.my, D.y, u) + Math.sin(i * 2.1) * 26 * u,
            10 + 16 * u,
            u * 0.4,
            'b',
          );
      }
      K.hit(1, 'aural', { R: 165, n: 40, size: 18, star: 84, ring: 150, flash: 0.7, shake: 10 });
      K.flames(D.x, D.foot, 150, 170, 40, 17, K.env(1, 2.05, 0.06, 0.4), 5, 'b');
    },
  ),
  'burn-up': ofPieces(
    2.2,
    2135,
    [
      [0.05, 'typeFire'],
      [0.9, 'explosion'],
    ],
    () => {
      K.dk(0.7);
      K.aura('w', { t0: 0.05, t1: 1.1, size: 20, n: 50, h: 1.7 });
      K.jet('w', { t0: 0.55, t1: 1.2, r0: 14, r1: 30, spr: 60, n: 50 });
      X.fh(0.9, 165, { flash: 0.6, star: 84, shake: 10 });
      K.tint('A', 'oscuro', 0.7, 1.3, 2.1);
      K.clouds('oscuro', { w: 'A', t0: 1.3, t1: 2.1, n: 6, W: 80, H: 60, r: 11 });
    },
  ),
  'burning-bulwark': ofPieces(1.8, 3890, [[0.1, 'typeFire']], (t, _s, A) => {
    K.dk(0.45);
    const q = K.env(0.08, 1.6, 0.25, 0.25);
    for (let i = 0; i < 40; i++) {
      const Q = Math.PI + (i / 39) * Math.PI;
      K.F(
        A.x + Math.cos(Q) * 72,
        A.foot + Math.sin(Q) * 126 + Math.sin(t * 14 + i) * 4,
        16 * q,
        0.1 + 0.3 * rnd(i),
      );
    }
    K.lz('A', 'lucha', 150, q);
    K.rings('lucha', { t0: 0.4, n: 2, R1: 100 });
  }),
  'burning-jealousy': ofPieces(
    2,
    3099,
    [
      [0.1, 'typeFire'],
      [0.95, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.65);
      for (const k of [-1, 1])
        K.gl('ojo', A.x + k * 20, A.y - 84, 16 * K.env(0.05, 0.9), k * 0.3, 'rosa');
      for (let i = 0; i < 40; i++) {
        const u = (t - 0.35 - i * 0.016) / 0.55;
        if (u > 0 && u < 1)
          K.F(
            mix(A.mx, D.x, u),
            mix(A.my, D.y, u) + (rnd(i) - 0.5) * 90 * u,
            9 + 12 * u,
            u * 0.5,
            i % 3 ? 'v' : 'n',
          );
      }
      X.fh(0.95, 110, { p: 'v' });
      K.tint('D', 'rosa', 0.4, 1, 1.9);
    },
  ),
  eruption: ofPieces(
    2.3,
    385,
    [
      [0.1, 'typeFire'],
      [1.04, 'impact'],
      [1.3, 'impact'],
      [1.6, 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.6);
      K.quake(0.1, 1.7, 5);
      const u = K.env(0.15, 1.1, 0.3, 0.2);
      for (let i = 0; i < 40; i++) {
        const w = (t * 2.2 + rnd(i)) % 1;
        K.F(A.x + (rnd(i + 9) - 0.5) * 60 * (0.4 + w), A.y - 40 - w * 140 * u, 15 * u, w * 0.6);
      }
      for (let i = 0; i < 9; i++) {
        const T = 0.7 + i * 0.1,
          k = span(t, T, T + 0.34),
          x = D.x + (rnd(i) - 0.5) * 170;
        if (k > 0 && k < 1) {
          K.gl('piedra', x - z * 60 * (1 - k), mix(-20, D.foot - 10, k), 18, k * 7, 'oscuro');
          K.F(x - z * 60 * (1 - k) - z * 8, mix(-20, D.foot - 10, k) - 14, 15, 0.2);
        }
      }
      for (const T of [1.04, 1.3, 1.6]) X.fh(T, 90, { w: [D.x + (T - 1.3) * 90, D.foot - 14] });
    },
  ),
  'fiery-dance': ofPieces(
    2,
    1574,
    [
      [0.1, 'typeFire'],
      [0.95, 'impact'],
      [1.3, 'statRise'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.45);
      s.a.x += Math.sin(t * 7) * 22 * K.env(0.05, 1.2);
      s.a.rot = Math.sin(t * 7) * 0.22 * K.env(0.05, 1.2);
      for (let i = 0; i < 26; i++) {
        const q = (i / 26) * TAU * 1.5 - t * 8 * z,
          [x, k] = K.pos('A');
        K.F(
          x + Math.cos(q) * 66,
          k + Math.sin(q) * 24 - (i - 13) * 3,
          11 * K.env(0.1, 1),
          0.2,
          'n',
          Math.sin(q) < 0 ? 1 : 0,
        );
      }
      K.jet('n', { t0: 0.6, t1: 1.2, n: 34, r1: 16, amp: 18 });
      X.fh(0.95, 100);
      X.up(1, 'rosa', 1.3, 1.95);
    },
  ),
  'fire-lash': ofPieces(
    1.7,
    2060,
    [
      [0.1, 'typeFire'],
      [0.65, 'cut'],
      [1, 'statFall'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.4);
      const u = span(t, 0.35, 0.65),
        w = 1 - span(t, 0.85, 1.1);
      if (u > 0 && w > 0)
        for (let i = 0; i < 34; i++) {
          const f = (i / 33) * out(u);
          K.F(
            mix(A.mx, D.x + z * 20, f),
            mix(A.my, D.y, f) - Math.sin(f * Math.PI * 1.5 + u * 3) * 60 * (1 - u * 0.6),
            (12 - f * 5) * w,
            0.1 + f * 0.3,
          );
        }
      K.cuts('lucha', { t0: 0.62, q: 0.5, L: 80, w: 15, c: 26 });
      X.fh(0.65, 95, { shake: 7 });
      X.down(1, 'metal', 1, 1.65);
    },
  ),
  'fire-pledge': ofPieces(
    2,
    1026,
    [
      [0.1, 'typeFire'],
      [0.82, 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.5);
      K.hop(0.05, 0.3, 12);
      for (let i = 0; i < 5; i++) {
        const T = 0.35 + i * 0.1,
          x = mix(A.x + z * 50, D.x, i / 4),
          q = mix(A.foot, D.foot, i / 4),
          w = K.env(T, T + 0.75, 0.12, 0.3);
        for (let k = 0; k < 10; k++)
          K.F(
            x + Math.sin(t * 16 + k * 2) * 6,
            q - k * 13 * w,
            15 * w * (1 - k * 0.08),
            k * 0.08,
            'n',
            i % 2,
          );
      }
      X.fh(0.82, 110, { w: [D.x, D.foot - 20] });
    },
  ),
  'flame-burst': ofPieces(
    1.8,
    889,
    [
      [0.1, 'typeFire'],
      [0.62, 'impact'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.4);
      K.ball('n', 0.3, 0.62, { r: 20, tail: 9 });
      X.fh(0.62, 100);
      for (let i = 0; i < 9; i++) {
        const q = (i / 9) * TAU,
          u = out(span(t, 0.62, 1.2));
        if (t > 0.62 && t < 1.3)
          K.F(
            D.x + Math.cos(q) * 130 * u,
            D.y + Math.sin(q) * 90 * u + 34 * u * u,
            13 * (1 - span(t, 0.95, 1.3)),
            0.2 + u * 0.4,
          );
      }
    },
  ),
  'fusion-flare': ofPieces(
    2.2,
    1879,
    [
      [0.1, 'typeFire'],
      [0.98, 'explosion'],
    ],
    (t, _s, A, D) => {
      K.dk(0.7);
      const u = out(span(t, 0.08, 0.6)),
        k = inn(span(t, 0.7, 0.98)),
        x = mix(A.x, D.x, k),
        q = mix(A.y - 100, D.y, k);
      if (t < 0.99) {
        for (let i = 0; i < 30; i++) {
          const Q = (i / 30) * TAU + t * 5;
          K.F(x + Math.cos(Q) * 34 * u, q + Math.sin(Q) * 34 * u, 15 * u, 0.3);
        }
        for (let i = 0; i < 9; i++)
          K.F(x + Math.cos(i) * 15 * u, q + Math.sin(i) * 15 * u, 21 * u, 0.05, 'w');
        K.lz([x, q], 'lucha', 190, u);
      }
      X.fh(0.98, 170, { flash: 0.7, star: 90, shake: 11 });
    },
  ),
  'heat-crash': ofPieces(
    2,
    1132,
    [
      [0.1, 'typeFire'],
      [0.84, 'quake'],
    ],
    (t, s) => {
      K.dk(0.45);
      const u = span(t, 0.1, 0.84),
        k = soft(span(t, 1.3, 1.7));
      K.tint('A', 'lucha', 0.6, 0.05, 1.2);
      K.size('A', 1.25, 0.1, 1.2);
      go(s, soft(u) * (1 - k), 0, 6);
      s.a.y -= 150 * Math.sin(Math.PI * u);
      if (u < 1) {
        const [x, q] = K.pos('A');
        for (let i = 0; i < 16; i++) K.F(x + (rnd(i) - 0.5) * 70, q - i * 6, 14, i / 16);
      }
      X.fh(0.84, 140, { shake: 12, star: 80, flash: 0.35 });
      s.d.s *= 1 - 0.24 * K.env(0.84, 1.3, 0.04, 0.25);
      K.cracks('lucha', 0.84, 1.8);
    },
  ),
  'magma-storm': ofPieces(
    2.3,
    752,
    [
      [0.1, 'typeFire'],
      [0.3, 'quake'],
      [0.9, 'impact'],
      [1.4, 'impact'],
    ],
    () => {
      K.dk(0.6);
      K.wash('lucha', 0.16, 0.1, 2.1);
      K.tornado('n', { t0: 0.2, t1: 2.1, R0: 60, R1: 84, h: 1.3, turns: 3, n: 80, r: 9 });
      K.rain('piedra', 'oscuro', { t0: 0.4, t1: 1.6, n: 14, r: 12, spin: 7 });
      K.cracks('lucha', 0.3, 2, { L: 110 });
      X.fh(0.9, 80);
      X.fh(1.4, 100);
    },
  ),
  'mind-blown': ofPieces(
    2.2,
    2502,
    [
      [0.1, 'typeFire'],
      [0.93, 'explosion'],
    ],
    (t, _s, A, D) => {
      K.dk(0.5);
      const u = span(t, 0.3, 0.92),
        x = mix(A.x, D.x, u),
        q = mix(A.y - 60, D.y, u) - Math.sin(u * Math.PI) * 90;
      if (t < 0.93 && t > 0.05) {
        K.gl('bola', x, q, 24, 0, 'luz');
        for (let i = 0; i < 6; i++)
          K.gl(
            'bola',
            x + Math.cos(i) * 12,
            q + Math.sin(i * 2) * 10,
            6,
            0,
            (['rojo', 'aural', 'oro'] as const)[i % 3],
          );
      }
      for (let i = 0; i < 24; i++) {
        const Q = (i / 24) * TAU,
          k = out(span(t, 0.93, 1.6));
        if (t > 0.93 && t < 1.8)
          K.gl(
            i % 2 ? 'estrella' : 'bola',
            D.x + Math.cos(Q) * 150 * k * (0.6 + 0.4 * rnd(i)),
            D.y + Math.sin(Q) * 110 * k,
            11 * (1 - span(t, 1.4, 1.8)),
            t * 5,
            (['rojo', 'aural', 'oro', 'cura', 'rosa'] as const)[i % 5],
          );
      }
      X.fh(0.93, 160, { flash: 0.7, star: 90, shake: 12 });
      X.recoil(1.6, 'r');
    },
  ),
  'mystical-fire': ofPieces(
    1.9,
    2047,
    [
      [0.1, 'typeFire'],
      [0.85, 'impact'],
      [1.2, 'statFall'],
    ],
    (t, _s, A, D) => {
      K.dk(0.55);
      for (let k = 0; k < 2; k++)
        for (let i = 0; i < 24; i++) {
          const u = (t - 0.2 - i * 0.025) / 0.55;
          if (u > 0 && u < 1)
            K.F(
              mix(A.mx, D.x, u),
              mix(A.my, D.y, u) + Math.sin(u * 9 + k * Math.PI) * 34 * (1 - u * 0.5),
              12,
              0.1 + u * 0.3,
              k ? 'v' : 'n',
            );
        }
      K.hit(0.85, 'rosa', { star: 50, ring: 80, n: 0 });
      X.fh(0.86, 85);
      X.down(1, 'rosa', 1.2, 1.85);
    },
  ),
  'pyro-ball': ofPieces(
    2,
    2745,
    [
      [0.1, 'typeFire'],
      [0.82, 'explosion'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.45);
      K.hop(0.1, 0.4, 24);
      const u = span(t, 0.48, 0.82);
      K.gl(
        'piedra',
        A.x + z * 50,
        A.foot - 12 - 40 * Math.sin(Math.PI * span(t, 0.1, 0.5)),
        15 * (t < 0.48 ? span(t, 0.02, 0.12) : 0),
        t * 9,
        'roca',
      );
      K.lean(0.4, 0.6, -0.4);
      K.strike('pie', 'lucha', 0.4, 0.5, {
        r: 17,
        dx: A.x + z * 34 - D.x,
        dy: A.foot - 14 - D.y,
        dist: 30,
        hold: 0.05,
      });
      if (u > 0 && u < 1) {
        const x = mix(A.x + z * 50, D.x, u),
          q = mix(A.foot - 14, D.y, u) - Math.sin(u * Math.PI) * 30;
        for (let i = 0; i < 16; i++) K.F(x - z * i * 7, q + i * 1.5, 24 - i * 1.2, i / 16);
        K.gl('piedra', x, q, 15, t * 20, 'oscuro');
      }
      X.fh(0.82, 135, { flash: 0.4, star: 72, shake: 9 });
    },
  ),
  'raging-fury': ofPieces(
    2.1,
    3081,
    [
      [0, 'typeFire'],
      [0.45, 'blow'],
      [0.7, 'heavyBlow'],
      [0.95, 'heavyBlow'],
      [1.25, 'heavyBlow'],
    ],
    (t, s, _A, D) => {
      K.dk(0.6);
      K.tint('A', 'rojo', 0.6, 0.02, 1.8);
      K.aura('n', { t0: 0, t1: 1.8, size: 17, n: 40 });
      X.R(0.36, { in: 0.24, stay: 1.1 });
      s.a.x += Math.sin(t * 21) * 34 * K.env(0.38, 1.4, 0.05, 0.1);
      [0.45, 0.7, 0.95, 1.25].forEach((T, i) =>
        X.fh(T, 70 + i * 16, {
          w: [D.x + (i % 2 ? 24 : -24), D.y + (i - 1.5) * 16],
          shake: 5 + i * 2,
        }),
      );
    },
  ),
  'sacred-fire': ofPieces(
    2.1,
    341,
    [
      [0.1, 'typeFire'],
      [0.92, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.65);
      const u = K.env(0.05, 0.8, 0.25, 0.1);
      for (let i = 0; i < 5; i++) {
        const q = (i / 5) * TAU + t * 4;
        K.F(A.x + Math.cos(q) * 60, A.y - 20 + Math.sin(q) * 26, 15 * u, 0.2, i % 2 ? 'n' : 'w');
      }
      K.ball('w', 0.6, 0.92, { r: 30, grow: 0.4, tail: 14 });
      X.fh(0.92, 145, { flash: 0.5, star: 76 });
      K.flames(D.x, D.foot, 110, 150, 34, 15, K.env(0.95, 2), 7, 'w');
      K.lz('D', 'oro', 150, K.env(0.9, 2));
    },
  ),
  'searing-shot': ofPieces(
    2.1,
    1331,
    [
      [0.05, 'typeFire'],
      [0.62, 'impact'],
      [1, 'impact'],
    ],
    (t, _s, A) => {
      K.dk(0.6);
      K.gather('oro', 0.05, 0.6, { R: 110 });
      X.fh(0.62, 90, { w: 'A', push: 0 });
      for (let i = 0; i < 14; i++) {
        const q = (i / 14) * TAU,
          u = span(t, 0.62, 1.15);
        if (u > 0 && u < 1)
          K.F(
            A.x + Math.cos(q) * 300 * u,
            A.y + Math.sin(q) * 170 * u,
            19 * (1 - u * 0.4),
            0.1 + u * 0.3,
          );
      }
      X.fh(1, 130, { flash: 0.4 });
    },
  ),
  'shell-trap': ofPieces(
    2.1,
    2365,
    [
      [0.1, 'typeFire'],
      [0.82, 'impact'],
      [1.1, 'explosion'],
    ],
    () => {
      K.dk(0.5);
      K.icon('escudo', 'rojo', 0.05, 0.8, { w: 'A', r: 36 });
      for (let i = 0; i < 3; i++)
        K.tint('A', i % 2 ? 'oro' : 'lucha', 0.7, 0.2 + i * 0.18, 0.38 + i * 0.18);
      X.fh(0.82, 110, { w: 'A', push: 0, star: 60 });
      K.jet('n', { t0: 0.82, t1: 1.3, r0: 14, r1: 28, spr: 100, n: 46 });
      X.fh(1.1, 140, { flash: 0.4, shake: 9 });
    },
  ),
  'sizzly-slide': ofPieces(
    1.8,
    2701,
    [
      [0.1, 'typeFire'],
      [0.7, 'heavyBlow'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.4);
      X.R(0.68, { in: 0.4, arc: 0 });
      if (t > 0.2 && t < 1.05) {
        const [x, q] = K.pos('A');
        for (let i = 0; i < 22; i++)
          K.F(
            x - z * i * 8,
            A.foot + (K.foot('A')[1] - A.foot) - 8 - (i % 3) * 6,
            15 - i * 0.5,
            i / 22,
          );
      }
      X.fh(0.7, 115, { shake: 8 });
      K.flames(D.x, D.foot, 90, 90, 22, 11, K.env(0.75, 1.7), 4);
    },
  ),
  'temper-flare': ofPieces(
    1.8,
    3934,
    [
      [0.1, 'typeFire'],
      [0.72, 'heavyBlow'],
    ],
    (_t, _s, A) => {
      K.dk(0.5);
      K.icon('cruz', 'rojo', 0.05, 0.5, { w: 'A', r: 15, dx: 26, dy: -70, mode: 'beat' });
      K.tint('A', 'rojo', 0.6, 0.05, 1.1);
      K.sway(0.05, 0.45, 3, 70);
      X.R(0.7, { in: 0.24, back: 16 });
      K.strike('puno', 'lucha', 0.54, 0.72, { r: 36, dist: 110 });
      X.fh(0.72, 135, { flash: 0.4, star: 74, shake: 10 });
      K.clouds('luz', { w: [A.x, A.y - 60], t0: 0.1, t1: 0.6, n: 5, W: 90, H: 14, r: 9 });
    },
  ),
  'torch-song': ofPieces(
    2,
    3187,
    [
      [0.1, 'typeFire'],
      [0.9, 'impact'],
      [1.3, 'impact'],
      [1.4, 'statRise'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.5);
      for (let i = 0; i < 8; i++) {
        const T = 0.15 + i * 0.12,
          u = span(t, T, T + 0.55);
        if (u > 0 && u < 1) {
          const x = mix(A.mx, D.x, u),
            q = mix(A.my, D.y, u) + Math.sin(i * 2 + u * 6) * 26;
          K.F(x, q + 6, 15, 0.1 + u * 0.2);
          K.F(x - z * 10, q + 2, 10, 0.4);
          K.gl('nota', x, q, 14, 0, 'oro');
        }
      }
      X.fh(0.9, 90);
      X.fh(1.3, 80);
      X.up(1, 'rosa', 1.4, 1.95);
    },
  ),
  'v-create': ofPieces(
    2.4,
    1618,
    [
      [0.05, 'typeFire'],
      [0.98, 'heavyBlow'],
      [1.75, 'statFallLow'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.75);
      K.aura('n', { t0: 0.05, t1: 1, size: 18, n: 44, h: 1.6 });
      const q = K.env(0.2, 0.98, 0.2, 0.05);
      for (const k of [-1, 1])
        for (let i = 0; i < 9; i++) {
          const [x, w] = K.pos('A');
          K.F(x + k * i * 6, w - 60 - i * 9, 15 * q, i * 0.05, 'w');
        }
      X.R(0.98, { in: 0.24, gap: 20, back: 24, arc: 0 });
      const f = K.env(0.98, 1.7, 0.05, 0.4);
      if (f > 0)
        for (const k of [-1, 1])
          K.ln(
            [
              [D.x, D.foot],
              [D.x + k * 100, D.foot - 190],
            ],
            20 * f,
            k > 0 ? 'lucha' : 'oro',
          );
      X.fh(0.98, 185, { flash: 0.8, star: 100, shake: 14 });
      X.down(3, 'metal', 1.75, 2.35, 'A');
    },
  ),
  'blast-burn:2': resting('lucha'),
  'magma-storm:n': holding(
    [
      [0.03, 'typeFire'],
      [0.35, 'damage'],
    ],
    () => {
      K.dk(0.3);
      K.tornado('n', { t0: -0.3, t1: 1.05, R0: 58, R1: 76, h: 1.1, turns: 2.4, n: 60, r: 7.5 });
    },
  ),
  'shell-trap:1': part(
    1.2,
    [
      [0.05, 'barrier'],
      [0.35, 'charge'],
    ],
    () => {
      K.dk(0.4);
      K.icon('escudo', 'rojo', 0.05, 1.1, { w: 'A', r: 36 });
      K.icon('aviso', 'oro', 0.35, 1.1, { w: 'A', r: 13, dy: -84 });
    },
  ),
  'shell-trap:fail': part(1, [[0.2, 'moveFailed']], () => {
    K.icon('escudo', 'rojo', 0, 0.5, { w: 'A', r: 36 });
    K.clouds('luz', { w: 'A', t0: 0.35, t1: 0.95, n: 5, W: 70, H: 40, r: 9 });
  }),
};
MOVES['shell-trap:2'] = unleashed(MOVES['shell-trap'], 0.56, [
  [0.05, 'typeFire'],
  [0.82, 'impact'],
  [1.1, 'explosion'],
]);

export default MOVES;
