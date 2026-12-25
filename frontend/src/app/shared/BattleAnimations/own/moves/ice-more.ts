import { Draw, OwnMove } from '../frame';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';
import { charged, charging, part, unleashed } from './turns';

const shocks: Draw = () => K.crackle(0.2, 99, { w: 'A', n: 5 });
/** The blue flames that go round whoever is about to use Ice Burn */
const flames: Draw = (t, _s, A) => {
  for (let i = 0; i < 6; i++) {
    const q = (i / 6) * TAU + t * Math.PI;
    for (let k = 0; k < 3; k++)
      K.F(
        A.x + Math.cos(q) * 66,
        A.y + Math.sin(q) * 22 - k * 9,
        (13 - k * 4) * span(t, 0.15, 0.7),
        k * 0.3,
        'b',
        Math.sin(q) < 0 ? 1 : 0,
      );
  }
};
/** Ice Ball in its turn [n], from 1 to 5: a bigger ball each time */
const iceBall = (n: number): OwnMove =>
  part(
    1.4,
    [
      [0.05, 'typeIce'],
      [0.6, n > 3 ? 'explosion' : 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.15 + n * 0.07);
      const T0 = 0.6,
        u = inn(span(t, 0.1, T0)),
        k = 11 + n * 7;
      if (t < T0) {
        const x = mix(A.mx, D.x, u),
          q = mix(A.foot - k * 0.7, D.foot - k * 0.7, u);
        K.gl('bola', x, q, k * span(t, 0.02, 0.14), 0, 'hielo');
        K.gl('copo', x, q, k * 0.7 * span(t, 0.02, 0.14), u * 11 * z, 'hielo');
      }
      K.hit(T0, 'hielo', {
        R: 60 + n * 16,
        n: 0,
        star: 28 + n * 11,
        ring: 40 + n * 17,
        sp: 8 + n * 5,
        shake: 3 + n * 1.8,
        push: 7 + n * 4,
        flash: n > 3 ? 0.35 : 0,
      });
      K.shots('gema', 'hielo', {
        w: 'D',
        to: [D.x, D.foot],
        n: 3 + n * 2,
        t0: T0,
        gap: 0.01,
        fl: 0.5,
        spr: 90 + n * 34,
        arc: 60,
        r: 7 + n,
        spin: 7,
        pop: 0,
      });
    },
  );

const MOVES: Record<string, OwnMove> = {
  'aurora-veil': ofPieces(2, 1437, [[0.1, 'typeIce']], (t, _s, A) => {
    K.dk(0.5);
    const q = K.env(0.15, 1.8, 0.4, 0.3);
    for (let i = 0; i < 9; i++)
      K.ln(
        Array.from({ length: 9 }, (_, k) => [
          A.x - 90 + i * 22 + Math.sin(k * 0.7 + t * 4 + i) * 8,
          A.foot - 150 + k * 18,
        ]),
        10 * q,
        (['cura', 'aural', 'rosa'] as const)[i % 3],
        0.55,
        i % 2,
      );
    K.rain('copo', 'hielo', {
      w: 'A',
      t0: 0.3,
      t1: 1.4,
      n: 14,
      r: 7,
      W: 160,
      slant: 0,
      fl: 0.5,
      spin: 2,
      pop: 0,
    });
    K.rings('aural', { t0: 0.5, n: 2 });
  }),
  avalanche: ofPieces(
    2,
    553,
    [
      [0.1, 'typeIce'],
      [0.95, 'explosion'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.45);
      K.quake(0.2, 1.5, 6);
      for (let i = 0; i < 26; i++) {
        const u = span(t, 0.15 + rnd(i) * 0.5, 0.75 + rnd(i) * 0.5);
        if (u > 0 && u < 1) {
          const x = D.x - z * 170 * (1 - u) + (rnd(i + 3) - 0.5) * 100,
            q = mix(-30, D.foot - 10, inn(u));
          if (i % 3) K.pf(x, q, 17, 1, 'viento');
          else K.gl('piedra', x, q, 17, u * 9, 'hielo');
        }
      }
      K.hit(0.95, 'hielo', {
        w: [D.x, D.foot - 14],
        a: -1.57,
        open: 2.6,
        R: 120,
        n: 12,
        star: 40,
        shake: 9,
      });
      for (let i = 0; i < 6; i++)
        K.pf(D.x + (i - 2.5) * 24, D.foot - 6, 17, K.env(0.9, 1.8), 'viento', i % 2);
    },
  ),
  'chilly-reception': ofPieces(2, 2414, [[0.1, 'typeIce']], (_t, s) => {
    K.dk(0.4);
    K.hop(0.05, 0.3);
    K.icon('nota', 'aural', 0.1, 0.7, { w: 'A', r: 14, dy: -80 });
    K.rain('copo', 'hielo', {
      w: 'all',
      t0: 0.4,
      t1: 1.6,
      n: 46,
      r: 8,
      fl: 0.7,
      slant: 20,
      spin: 2,
      pop: 0,
    });
    K.wash('viento', 0.16, 0.4, 1.9);
    s.a.op = 1 - K.env(1.05, 1.95, 0.2, 0.15);
    K.clouds('viento', { w: 'A', t0: 0.9, t1: 1.9, n: 9, W: 90, H: 60, r: 14 });
  }),
  'freeze-shock': ofPieces(
    2.3,
    1057,
    [
      [0.05, 'typeIce'],
      [1.08, 'heavyBlow'],
      [1.12, 'typeElectric'],
    ],
    (t, _s, _A, _D, z) => {
      K.dk(0.65);
      K.gather('hielo', 0.05, 0.6, { R: 100 });
      K.crackle(0.1, 0.7, { w: 'A', n: 6 });
      X.R(1.08, { in: 0.3, gap: 20 });
      if (t > 0.75 && t < 1.12) {
        const [x, q] = K.pos('A');
        for (let i = 0; i < 9; i++)
          K.gl(
            'cristal',
            x - z * i * 14,
            q + (rnd(i) - 0.5) * 60,
            22 - i,
            z * 1.57,
            'hielo',
            1 - i / 10,
          );
      }
      X.big(1.08, 'hielo', { ring: 130 });
      K.crackle(1.1, 1.9, { n: 8, R: 64 });
      K.bolt(1.12, { w: 6 });
    },
  ),
  'freezy-frost': ofPieces(
    2,
    1605,
    [
      [0.1, 'typeIce'],
      [1.05, 'explosion'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.5);
      for (let i = 0; i < 6; i++) {
        const q = (i / 6) * TAU + 0.3,
          u = out(span(t, 0.15 + i * 0.06, 0.5 + i * 0.06)),
          w = 1 - span(t, 1.05, 1.15);
        K.gl(
          'cristal',
          D.x + Math.cos(q) * mix(150, 50, u),
          D.y + Math.sin(q) * mix(110, 44, u),
          34 * u * w,
          q + 1.57,
          (['hielo', 'aural', 'rosa'] as const)[i % 3],
          1,
          Math.sin(q) < 0,
        );
      }
      K.hit(1.05, 'hielo', { R: 130, n: 14, star: 70, ring: 130, sp: 30, flash: 0.4, shake: 8 });
      K.shots('gema', 'hielo', {
        w: 'D',
        to: 'D',
        n: 12,
        t0: 1.06,
        gap: 0.01,
        fl: 0.6,
        spr: 240,
        arc: 50,
        r: 11,
        spin: 7,
        pop: 0,
      });
    },
  ),
  'frost-breath': ofPieces(
    1.7,
    783,
    [
      [0.1, 'typeIce'],
      [0.72, 'impact'],
    ],
    () => {
      K.dk(0.4);
      K.jet('hielo', { t0: 0.15, t1: 1, r0: 5, r1: 22, spr: 80, n: 50, arc: 0 });
      K.shots('copo', 'hielo', {
        n: 9,
        t0: 0.25,
        gap: 0.07,
        fl: 0.45,
        r: 9,
        spr: 90,
        spin: 4,
        pop: 0,
      });
      K.hit(0.72, 'hielo', { star: 56, n: 0, ring: 80, sp: 24, flash: 0.3 });
    },
  ),
  'glacial-lance': ofPieces(
    2.2,
    1910,
    [
      [0.1, 'typeIce'],
      [0.92, 'volley'],
      [1.06, 'volley'],
      [1.2, 'explosion'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.7);
      for (let i = 0; i < 5; i++) {
        const w = out(span(t, 0.1 + i * 0.06, 0.4 + i * 0.06)),
          u = inn(span(t, 0.68 + i * 0.07, 0.92 + i * 0.07));
        if (u < 1)
          K.gl(
            'cristal',
            mix(A.x + (i - 2) * 38, D.x + (i - 2) * 10, u),
            mix(A.y - 96 - (i % 2) * 14, D.y, u),
            38 * w,
            mix(0, z * 1.9, span(t, 0.45, 0.65)),
            i % 2 ? 'aural' : 'hielo',
          );
        K.hit(0.92 + i * 0.07, 'hielo', {
          w: [D.x + (i - 2) * 10, D.y],
          star: 30,
          n: 3,
          ring: 40,
          sp: 8,
          push: 5,
        });
      }
      X.big(1.2, 'hielo', { n: 20, star: 80 });
    },
  ),
  glaciate: ofPieces(
    2.2,
    796,
    [
      [0.1, 'typeIce'],
      [1, 'impact'],
      [1.35, 'statFall'],
    ],
    (t) => {
      K.dk(0.6);
      K.rings('hielo', { t0: 0.1, n: 4, R1: 420, gap: 0.16, len: 0.9, sq: 0.5 });
      for (let i = 0; i < 16; i++) {
        const T = 0.3 + i * 0.04;
        K.gl(
          'cristal',
          20 + i * 32,
          236 - (i % 2) * 40,
          26 * out(span(t, T, T + 0.2)) * (1 - span(t, 1.85, 2.1)),
          i % 2 ? 0.2 : -0.2,
          'hielo',
          1,
          i % 2,
        );
      }
      K.wash('hielo', 0.2, 0.3, 2);
      K.hit(1, 'hielo', { R: 110, n: 12, star: 50, ring: 110, sp: 24 });
      X.down(1, 'aural', 1.35, 2.05);
    },
  ),
  hail: ofPieces(2.2, 124, [[0.1, 'typeIce']], (t) => {
    K.dk(0.5);
    for (let i = 0; i < 9; i++) {
      const u = out(span(t, 0.1 + i * 0.04, 0.6 + i * 0.04));
      if (u)
        K.pf(i * 64, mix(-40, 14 + (i % 3) * 9, u), 32, u * (1 - span(t, 1.9, 2.2)), 'viento', 1);
    }
    K.rain('gema', 'hielo', {
      w: 'all',
      n: 60,
      t0: 0.5,
      t1: 1.8,
      r: 8,
      spin: 6,
      fl: 0.3,
      slant: 60,
    });
    K.wash('hielo', 0.14, 0.5, 2.1);
  }),
  'ice-ball': ofPieces(
    1.7,
    385,
    [
      [0.1, 'typeIce'],
      [0.66, 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.35);
      const u = inn(span(t, 0.15, 0.66));
      if (t < 0.67 && t > 0.05) {
        const x = mix(A.mx, D.x, u),
          q = mix(A.foot - 20, D.y, u),
          k = 14 + 18 * u;
        K.gl('bola', x, q, k * span(t, 0.05, 0.2), 0, 'hielo');
        K.gl('copo', x, q, k * 0.7, u * 9 * z, 'hielo');
      }
      K.hit(0.66, 'hielo', { R: 90, n: 0, star: 46, sp: 20 });
      K.shots('gema', 'hielo', {
        w: 'D',
        to: [D.x, D.foot],
        n: 9,
        t0: 0.67,
        gap: 0.01,
        fl: 0.5,
        spr: 180,
        arc: 70,
        r: 10,
        spin: 7,
        pop: 0,
      });
    },
  ),
  'ice-burn': ofPieces(
    2.3,
    1070,
    [
      [0.05, 'typeIce'],
      [1.08, 'explosion'],
    ],
    () => {
      K.dk(0.65);
      K.gather('hielo', 0.05, 0.6, { R: 100 });
      K.aura('aural', { t0: 0.1, t1: 0.9, size: 15 });
      K.tornado('hielo', { t0: 0.75, t1: 2, R0: 40, R1: 70, h: 1.4, n: 40 });
      K.tornado('b', { t0: 0.85, t1: 1.9, R0: 24, R1: 44, h: 1.5, n: 40 });
      X.big(1.08, 'hielo', { star: 60 });
      K.tint('D', 'hielo', 0.6, 1.1, 2.1, 3);
    },
  ),
  'ice-hammer': ofPieces(
    1.9,
    1269,
    [
      [0.1, 'typeIce'],
      [0.75, 'heavyBlow'],
      [1.25, 'statFall'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.45);
      X.R(0.66, { arc: 44, in: 0.42 });
      const u = inn(span(t, 0.54, 0.75));
      if (t > 0.25 && t < 1.05) {
        const w = K.env(0.25, 1.05, 0.15, 0.15);
        K.ln(
          [
            [D.x - z * 70, D.y - 20],
            [D.x - z * 10, D.y - 100 + 96 * u],
          ],
          7,
          'lodo',
          w,
        );
        K.gl('puno', D.x, D.y - 110 + 106 * u, 38 * w, 0, 'hielo', 1, 0, z);
      }
      X.big(0.75, 'hielo', { n: 14, R: 120, sp: 26, flash: 0.35 });
      K.spikes('cristal', 'hielo', { t0: 0.78, n: 7, h: 30, W: 140, len: 0.9 });
      X.down(1, 'aural', 1.25, 1.8, 'A');
    },
  ),
  'ice-spinner': ofPieces(
    1.8,
    2122,
    [
      [0.1, 'typeIce'],
      [0.6, 'blow'],
      [0.82, 'blow'],
      [1.05, 'blow'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.35);
      for (let i = 0; i < 12; i++)
        K.gl(
          'copo',
          mix(A.x, D.x, i / 11),
          mix(A.foot, D.foot, i / 11),
          8 * K.env(0.2 + i * 0.03, 1.4),
          i,
          'hielo',
          1,
          1,
        );
      X.R(0.55, { stay: 0.7, arc: 0 });
      s.a.rot = z * TAU * 4 * soft(span(t, 0.2, 1.3));
      K.tornado('hielo', { w: 'A', t0: 0.3, t1: 1.3, R0: 50, R1: 30, h: 1, n: 34, r: 6 });
      for (const T of [0.6, 0.82, 1.05]) K.hit(T, 'hielo', { star: 34, n: 5, sp: 14, ring: 50 });
    },
  ),
  'mountain-gale': ofPieces(
    2.1,
    2047,
    [
      [0.1, 'typeIce'],
      [0.82, 'impact'],
      [0.98, 'impact'],
      [1.14, 'impact'],
      [1.3, 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.45);
      K.winds('viento', { n: 9, t0: 0.1, t1: 1.6, w: 4 });
      for (let i = 0; i < 4; i++) {
        const u = span(t, 0.3 + i * 0.16, 0.82 + i * 0.16);
        if (u > 0 && u < 1)
          K.gl(
            'piedra',
            mix(A.x - z * 60, D.x, u),
            mix(70 + (i % 2) * 90, D.y + (i - 1.5) * 12, u),
            34 - i * 3,
            u * 7 * z,
            'hielo',
          );
        K.hit(0.82 + i * 0.16, 'hielo', {
          star: 36 + i * 6,
          n: 8,
          sp: 14,
          shake: 6,
          w: [D.x, D.y + (i - 1.5) * 12],
        });
      }
    },
  ),
  'triple-axel': ofPieces(
    2.1,
    1711,
    [
      [0.1, 'typeIce'],
      [0.55, 'blow'],
      [0.86, 'blow'],
      [1.2, 'heavyBlow'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.4);
      X.R(0.45, { stay: 1, arc: 30 });
      s.a.rot = z * TAU * 3 * soft(span(t, 0.4, 1.4));
      s.a.y -= 30 * K.env(0.45, 1.4);
      [0.55, 0.86, 1.2].forEach((T, i) => {
        K.ln(
          X.arc(D.x, D.y + 10, 60 + i * 10, t * 14, t * 14 + 3.4, 0.34),
          6 * K.env(T - 0.15, T + 0.15, 0.06, 0.1),
          'hielo',
        );
        K.hit(T, 'hielo', {
          star: 34 + i * 14,
          n: 5 + i * 5,
          ring: 50 + i * 24,
          sp: 10 + i * 9,
          shake: 4 + i * 2,
        });
      });
    },
  ),
  'freeze-shock:1': charging(
    'hielo',
    1.4,
    [
      [0.03, 'typeIce'],
      [0.15, 'charge'],
    ],
    shocks,
  ),
  'freeze-shock:wait': charged('hielo', shocks),
  'ice-burn:1': charging(
    'hielo',
    1.4,
    [
      [0.03, 'typeIce'],
      [0.15, 'charge'],
    ],
    flames,
  ),
  'ice-burn:wait': charged('hielo', flames),
  'ice-ball:1': iceBall(1),
  'ice-ball:2': iceBall(2),
  'ice-ball:3': iceBall(3),
  'ice-ball:4': iceBall(4),
  'ice-ball:5': iceBall(5),
};
MOVES['freeze-shock:2'] = unleashed(MOVES['freeze-shock'], 0.7, [
  [0.05, 'typeIce'],
  [1.08, 'heavyBlow'],
  [1.12, 'typeElectric'],
]);
MOVES['ice-burn:2'] = unleashed(MOVES['ice-burn'], 0.65, [
  [0.05, 'typeIce'],
  [1.08, 'explosion'],
]);

export default MOVES;
