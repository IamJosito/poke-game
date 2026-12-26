import { Draw, OwnMove } from '../frame';
import { inn, mix, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';

/** The turns of Rollout, from 1 to 5: each one is bigger */
const roll =
  (n: number): Draw =>
  (t, s, A, D, z) => {
    const k = 0.7 + n * 0.16;
    K.dk(0.12 + n * 0.07);
    K.run(0.1, 0.62 - n * 0.05, 1.05, 1.42, { e: inn, arc: 0, gap: 40 });
    s.a.rot = z * TAU * (2 + n) * inn(span(t, 0.04, 0.62 - n * 0.05));
    s.a.s *= 1 - 0.12 * K.env(0.02, 1.4);
    const [x, y, h] = K.pos('A'),
      T = 0.62 - n * 0.05;
    if (t < T + 0.02)
      for (let i = 0; i < 6 + n * 2; i++) {
        const q = s.a.rot + (i / (6 + n * 2)) * TAU;
        K.gl(
          'piedra',
          x + Math.cos(q) * h * (0.44 + n * 0.025),
          y + 6 + Math.sin(q) * h * (0.44 + n * 0.025),
          11 * k,
          q,
          'roca',
          span(t, 0.02, 0.12),
          i % 2,
        );
      }
    K.clouds('arena', {
      w: [x - z * 40, (D.foot + A.foot) / 2],
      t0: 0.18,
      t1: 0.9,
      n: 4 + n * 2,
      r: 7 + n * 2,
      H: 14,
      W: 60 + n * 20,
    });
    K.hit(T, 'roca', {
      R: 60 + n * 22,
      n: 8 + n * 6,
      star: 34 + n * 11,
      ring: 40 + n * 20,
      shake: 3 + n * 1.8,
      flash: n > 3 ? 0.4 : 0,
      push: 8 + n * 4,
    });
    if (n > 2) K.cracks('roca', T, 1.3, { L: 50 + n * 22 });
  };

export default {
  'ancient-power': ofPieces(
    2.1,
    403,
    [
      [0.05, 'typeRock'],
      [1.02, 'volley'],
      [1.17, 'volley'],
      [1.3, 'impact'],
    ],
    () => {
      K.dk(0.5);
      K.orbit('piedra', 'roca', { n: 7, R: 80, spd: 4, r: 15, t0: 0.05, t1: 0.9, rise: 1 });
      K.aura('veneno', { t0: 0.1, t1: 0.9, n: 24 });
      K.rings('veneno', { t0: 0.3, n: 2 });
      K.shots('piedra', 'roca', {
        w: 'A',
        n: 7,
        t0: 0.72,
        gap: 0.05,
        fl: 0.3,
        r: 15,
        spr: 70,
        spin: 7,
        tail: 4,
        arc: 40,
      });
      K.hit(1.3, 'veneno', { R: 100, n: 20, ring: 90, shake: 7 });
    },
  ),
  'power-gem': ofPieces(
    1.8,
    416,
    [
      [0, 'charge'],
      [0.55, 'typeRock'],
      [1.12, 'impact'],
    ],
    (t, _s, A) => {
      K.dk(0.5);
      const e = K.env(0.08, 0.6, 0.15, 0.1);
      (['rojo', 'aural', 'cura', 'oro', 'rosa'] as const).forEach((c, i) => {
        const q = (i / 5) * TAU + t * 5;
        K.gl('gema', A.mx + Math.cos(q) * 34 * e, A.my - 10 + Math.sin(q) * 34 * e, 11 * e, 0, c);
        K.beam(c, 0.55 + i * 0.05, 1.15, { w: 4, amp: 10, f: 7, wave: 1 + i * 0.4 });
      });
      K.hit(1.12, 'luz', { star: 60, ring: 90, sp: 30, n: 6, flash: 0.4 });
      K.shots('gema', 'rosa', {
        w: 'D',
        n: 8,
        t0: 1.13,
        gap: 0.01,
        fl: 0.5,
        spr: 180,
        arc: 50,
        r: 8,
        spin: 5,
        pop: 0,
      });
    },
  ),
  'rock-blast': ofPieces(
    1.8,
    584,
    [
      [0.1, 'typeRock'],
      [0.38, 'volley'],
      [0.6, 'volley'],
      [0.82, 'volley'],
      [1.04, 'volley'],
      [1.26, 'volley'],
    ],
    () => {
      K.dk(0.2);
      K.shots('piedra', 'roca', {
        n: 5,
        t0: 0.12,
        gap: 0.22,
        fl: 0.26,
        r: 17,
        arc: 12,
        spr: 34,
        spin: 12,
        pop: 1.3,
      });
      for (let i = 0; i < 5; i++) {
        K.quake(0.38 + i * 0.22, 0.5 + i * 0.22, 4);
        K.lean(0.08 + i * 0.22, 0.2 + i * 0.22, 0.16);
      }
    },
  ),
  'rock-polish': ofPieces(1.7, 752, [[0.1, 'typeRock']], () => {
    K.dk(0.2);
    K.orbit('piedra', 'roca', { n: 4, R: 48, spd: 14, r: 8, sq: 0.8, t1: 1 });
    K.sway(0.1, 1, 4, 40);
    [0.3, 0.55, 0.8].forEach((T, i) =>
      K.icon('brillo', 'luz', T, T + 0.4, {
        w: 'A',
        r: 17,
        dx: [-26, 22, 0][i],
        dy: [-26, 8, -44][i],
      }),
    );
    K.tint('A', 'luz', 0.5, 0.8, 1.5);
    K.winds('aural', { n: 5, t0: 1, t1: 1.6, w: 2, amp: 0, len: 0.3 });
  }),
  'rock-slide': ofPieces(
    2,
    858,
    [
      [0.1, 'typeRock'],
      [0.55, 'blow'],
      [0.8, 'blow'],
      [1.05, 'heavyBlow'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.3);
      K.quake(0.3, 1.6, 5);
      for (let i = 0; i < 16; i++) {
        const T = 0.15 + i * 0.065,
          u = (t - T) / 0.4,
          X = D.x + (rnd(i) - 0.5) * 130;
        if (u > 0 && u < 1)
          K.gl(
            'piedra',
            X - z * 40 * (1 - u),
            mix(-30, D.foot - 8, inn(u)),
            12 + 11 * rnd(i + 3),
            u * 5 + i,
            'roca',
          );
        if (u >= 1) {
          const b = span(t, T + 0.4, T + 0.8);
          if (b < 1) {
            K.gl(
              'piedra',
              X + (rnd(i + 8) - 0.5) * 70 * b,
              D.foot - 8 - 24 * Math.sin(Math.PI * b),
              (12 + 11 * rnd(i + 3)) * (1 - b * 0.6),
              i + b * 4,
              'roca',
            );
            K.pf(X, D.foot, 12, 1 - b, 'arena');
          }
        }
      }
      K.blink(0.55, 1.5, 7);
    },
  ),
  'rock-throw': ofPieces(
    1.4,
    995,
    [
      [0.1, 'typeRock'],
      [0.56, 'impact'],
    ],
    () => {
      K.dk(0.15);
      K.lean(0.05, 0.3, -0.3);
      K.shots('piedra', 'roca', {
        n: 1,
        t0: 0.2,
        fl: 0.36,
        r: 24,
        arc: 70,
        spr: 0,
        spin: 7,
        pop: 0,
      });
      K.hit(0.56, 'roca', { R: 80, n: 14, star: 46, ring: 0, shake: 6 });
      K.shots('piedra', 'roca', {
        w: 'D',
        n: 7,
        t0: 0.57,
        gap: 0.01,
        fl: 0.45,
        spr: 140,
        arc: 50,
        r: 8,
        spin: 8,
        pop: 0,
      });
    },
  ),
  rollout: ofPieces(
    1.8,
    1039,
    [
      [0.1, 'typeRock'],
      [0.62, 'heavyBlow'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.2);
      K.run(0.12, 0.62, 1.1, 1.5, { e: inn, arc: 0, gap: 40 });
      s.a.rot = z * TAU * 4 * inn(span(t, 0.05, 0.62));
      s.a.s *= 0.88;
      const [x, y, h] = K.pos('A');
      if (t < 0.64)
        for (let i = 0; i < 10; i++) {
          const q = s.a.rot + (i / 10) * TAU;
          K.gl(
            'piedra',
            x + Math.cos(q) * h * 0.5,
            y + 6 + Math.sin(q) * h * 0.5,
            13,
            q,
            'roca',
            span(t, 0.02, 0.15),
            i % 2,
          );
        }
      K.clouds('arena', {
        w: [x - z * 40, D.foot * 0.5 + A.foot * 0.5],
        t0: 0.2,
        t1: 0.9,
        n: 7,
        r: 11,
        H: 14,
        W: 80,
      });
      K.hit(0.62, 'roca', { R: 100, n: 20, star: 54, ring: 80, shake: 8, push: 16 });
    },
  ),
  sandstorm: ofPieces(2.4, 1238, [[0.1, 'typeRock']], (_t, s) => {
    K.dk(0.25);
    K.hop(0.08, 0.34);
    K.wash('arena', 0.34, 0.3, 2.3);
    K.winds('arena', { n: 16, t0: 0.15, t1: 2.1, w: 4, amp: 16, len: 0.45 });
    for (const k of [0, 1])
      K.rain('bola', 'arena', {
        w: 'all',
        n: 60,
        t0: 0.2,
        t1: 2,
        r: 3 + k * 2,
        slant: 340,
        fl: 0.45,
        pop: 0,
      });
    K.clouds('arena', {
      w: 'C',
      n: 16,
      t0: 0.4,
      t1: 2.3,
      W: s.w + 48,
      H: (200 * s.h) / 238,
      r: 24,
    });
  }),
  'smack-down': ofPieces(
    1.7,
    1406,
    [
      [0.1, 'typeRock'],
      [0.62, 'impact'],
      [0.8, 'impact'],
    ],
    (t, s, _A, D) => {
      K.dk(0.25);
      const u = K.env(0.05, 0.62, 0.25, 0.02);
      s.d.y = -40 * u + (t > 0.62 ? -40 * (1 - inn(span(t, 0.62, 0.8))) : 0);
      K.shots('piedra', 'roca', {
        n: 1,
        t0: 0.28,
        fl: 0.34,
        r: 21,
        arc: -10,
        spr: 0,
        to: [D.x, D.y - 40],
        spin: 9,
        tail: 4,
        pop: 0,
      });
      K.hit(0.62, 'roca', { w: [D.x, D.y - 30], R: 70, star: 44, n: 10 });
      K.hit(0.8, 'arena', {
        w: [D.x, D.foot - 8],
        n: 16,
        a: -1.57,
        open: 2.6,
        star: 0,
        ring: 0,
        shake: 8,
      });
      K.rings('arena', { w: [D.x, D.foot - 6], t0: 0.8, n: 1, sq: 0.28 });
      K.icon('flecha', 'roca', 0.95, 1.6, { q: Math.PI, r: 16, dy: -58 });
    },
  ),
  'stealth-rock': ofPieces(1.9, 1605, [[0.1, 'typeRock']], (t, _s, A, D) => {
    K.dk(0.4);
    for (let i = 0; i < 7; i++) {
      const u = soft(span(t, 0.1 + i * 0.05, 0.65 + i * 0.05)),
        e = 1 - span(t, 1.6, 1.85),
        q = (i / 7) * TAU + 0.5,
        X = D.x + Math.cos(q) * 86,
        Y = D.y + 14 + Math.sin(q) * 40;
      if (u)
        K.gl(
          'cristal',
          mix(A.x, X, u),
          mix(A.y, Y, u) - Math.sin(u * Math.PI) * 60 + Math.sin(t * 4 + i) * 4,
          21 * e,
          q * 0.3,
          'roca',
          u < 1 ? 1 : 0.55 + 0.45 * Math.sin(t * 6 + i),
          Math.sin(q) < 0,
        );
    }
    K.rings('roca', { w: 'D', t0: 1, n: 1, sq: 0.4, R1: 100, len: 0.6 });
  }),
  'stone-edge': ofPieces(
    2,
    1680,
    [
      [0.1, 'typeRock'],
      [0.45, 'quake'],
      [0.74, 'explosion'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.5);
      K.hop(0.1, 0.4, 22);
      K.quake(0.4, 1.2, 6);
      for (let i = 0; i < 5; i++)
        K.spikes('cristal', 'roca', {
          w: 'D',
          t0: 0.45 + i * 0.07,
          n: 2,
          W: 120 - i * 26,
          h: 34 + i * 9,
          len: 1,
          gap: 0.02,
          q: (i - 2) * 0.1,
        });
      K.hit(0.74, 'roca', { R: 130, n: 24, star: 74, ring: 100, flash: 0.5, shake: 11 });
      K.blink(0.74, 1.3, 4);
      K.cracks('roca', 0.45, 1.8);
    },
  ),
  'wide-guard': ofPieces(1.7, 1817, [[0.1, 'barrier']], () => {
    K.dk(0.35);
    K.wall('oro', 0.1, 1.6, { k: 'escudo', rows: 1, d: 60, r: 21, h: 0.95 });
    K.wall('roca', 0.2, 1.55, { k: 'hexa', rows: 3, d: 44, r: 17, h: 1.2 });
    K.rings('oro', { t0: 0.5, n: 2, R1: 130 });
  }),
  'rollout:1': ofPieces(
    1.5,
    2608,
    [
      [0.1, 'typeRock'],
      [0.57, 'blow'],
    ],
    roll(1),
  ),
  'rollout:2': ofPieces(
    1.5,
    2745,
    [
      [0.1, 'typeRock'],
      [0.52, 'blow'],
    ],
    roll(2),
  ),
  'rollout:3': ofPieces(
    1.5,
    2882,
    [
      [0.1, 'typeRock'],
      [0.47, 'heavyBlow'],
    ],
    roll(3),
  ),
  'rollout:4': ofPieces(
    1.5,
    3019,
    [
      [0.1, 'typeRock'],
      [0.42, 'quake'],
    ],
    roll(4),
  ),
  'rollout:5': ofPieces(
    1.5,
    3156,
    [
      [0.1, 'typeRock'],
      [0.37, 'quake'],
    ],
    roll(5),
  ),
} as Record<string, OwnMove>;
