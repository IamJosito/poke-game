import { Fighter, OwnMove } from '../frame';
import { inn, mix, out, rnd, span } from '../maths';
import { K, ofPieces } from '../pieces';

type Point = [x: number, y: number];

/** The light that Solar Beam gathers; [k] how much there is already */
const solar = (k: number, t: number, A: Fighter): void => {
  for (let i = 0; i < 5; i++)
    K.ln(
      [
        [A.x - 80 + i * 40, -10],
        [A.x, A.y],
      ],
      3,
      'oro',
      k * (0.4 + 0.15 * Math.sin(t * 5 + i)),
      1,
    );
  K.tint('A', 'oro', 0.45 * k + 0.1 * Math.sin(t * 6) * k, -1, 99);
  K.gather('oro', -1, 99, { R: 90, n: Math.round(18 * k), r: 3 });
};

const MOVES: Record<string, OwnMove> = {
  absorb: ofPieces(
    1.6,
    186,
    [
      [0.1, 'typeGrass'],
      [1, 'healing'],
    ],
    () => {
      K.dk(0.3);
      K.hit(0.3, 'planta', { n: 0, star: 0, ring: 40, sp: 8, push: 4 });
      K.tint('D', 'planta', 0.4, 0.25, 1.1);
      K.drain('planta', { n: 7, t0: 0.4, t1: 0.85, r: 6, arc: 24 });
      K.heal(1, 1.55);
    },
  ),
  aromatherapy: ofPieces(2, 509, [[0.1, 'typeGrass']], () => {
    K.dk(0.2);
    K.clouds('hada', { w: 'A', n: 9, t0: 0.1, t1: 1.7, W: 170, H: 80, r: 15 });
    K.rise('flor', 'hada', { n: 9, W: 150, r: 10, spin: 2, t0: 0.3 });
    K.rise('brillo', 'cura', { n: 12, W: 140, r: 6, t0: 0.6 });
    K.winds('hada', { n: 3, amp: 16, w: 2, t0: 0.2, t1: 1.6, len: 0.8 });
  }),
  'bullet-seed': ofPieces(
    1.6,
    615,
    [
      [0.1, 'typeGrass'],
      [0.37, 'volley'],
      [0.51, 'volley'],
      [0.65, 'volley'],
    ],
    () => {
      K.dk(0.2);
      K.shots('semilla', 'planta', { n: 12, t0: 0.15, gap: 0.07, fl: 0.22, arc: 4, r: 7, spr: 50 });
      for (let i = 0; i < 12; i++) K.hop(0.15 + i * 0.07, 0.2 + i * 0.07, 1.5);
    },
  ),
  'giga-drain': ofPieces(
    2.2,
    721,
    [
      [0.1, 'typeGrass'],
      [0.52, 'impact'],
      [1.3, 'healing'],
    ],
    (t, _s, A, D) => {
      K.dk(0.55);
      for (let j = 0; j < 4; j++) {
        const u = span(t, 0.15 + j * 0.05, 0.5 + j * 0.05),
          e = 1 - span(t, 1.5, 1.8),
          P: Point[] = [];
        for (let i = 0; i <= 20; i++) {
          const v = (i / 20) * u;
          P.push([
            mix(A.x, D.x, v),
            mix(A.foot - 20, D.y, v) +
              Math.sin(v * 7 + j * 1.6 + t * 4) * 22 * Math.sin(Math.PI * v),
          ]);
        }
        if (u && e) K.ln(P, 4.6 * e, 'planta', 1, j % 2);
      }
      K.tint('D', 'planta', 0.55, 0.5, 1.6);
      K.hit(0.52, 'planta', { star: 0 });
      K.drain('planta', { n: 26, t0: 0.6, t1: 1.45, r: 11, arc: 44 });
      K.aura('cura', { t0: 1.1, t1: 2.15, n: 22 });
      K.heal(1.3, 2.15);
    },
  ),
  'grassy-terrain': ofPieces(2.2, 982, [[0.1, 'typeGrass']], (t, s) => {
    K.dk(0.1);
    K.wash('cura', 0.16, 0.3, 2.1);
    for (let i = 0; i < 60; i++) {
      const x = rnd(i) * s.w,
        y = (128 + rnd(i + 70) * 104) * (s.h / 238),
        away = Math.abs(x / s.w - 0.5) * 0.8,
        u = out(span(t, 0.15 + away, 0.5 + away)) * (1 - span(t, 1.95, 2.2));
      K.gl(
        'hoja',
        x,
        y - 8 * u,
        (8 + 5 * rnd(i + 3)) * u,
        Math.sin(t * 3 + x / 40) * 0.3,
        'planta',
        1,
        1,
      );
    }
    for (let i = 0; i < 9; i++) {
      const u = out(span(t, 0.9 + i * 0.06, 1.2 + i * 0.06)) * (1 - span(t, 1.95, 2.2));
      K.gl(
        'flor',
        ((30 + i * 56) * s.w) / 512,
        ((150 + rnd(i) * 74) * s.h) / 238,
        7 * u,
        t,
        i % 2 ? 'hada' : 'oro',
        1,
        1,
      );
    }
    K.rise('brillo', 'cura', { n: 10, W: 200, t0: 0.8, r: 5 });
  }),
  ingrain: ofPieces(
    2,
    902,
    [
      [0.1, 'typeGrass'],
      [1.2, 'healing'],
    ],
    (t, _s, A) => {
      K.dk(0.25);
      for (let j = 0; j < 7; j++) {
        const u = out(span(t, 0.15 + j * 0.04, 0.7 + j * 0.04)) * (1 - span(t, 1.75, 2)),
          q = Math.PI * (j / 6),
          P: Point[] = [];
        for (let i = 0; i <= 10; i++) {
          const v = (i / 10) * u;
          P.push([
            A.x + Math.cos(q) * 105 * v,
            A.foot - 8 + Math.sin(q) * 14 * v + Math.sin(i * 1.5 + j) * 5 * v,
          ]);
        }
        if (u) K.ln(P, 5 * (1 - 0.3 * u), j % 2 ? 'lodo' : 'planta');
      }
      K.drain('cura', { from: [A.x - 90, A.foot], to: 'A', n: 6, t0: 0.7, t1: 1.2, r: 6, arc: 14 });
      K.drain('cura', {
        from: [A.x + 90, A.foot],
        to: 'A',
        n: 6,
        t0: 0.75,
        t1: 1.25,
        r: 6,
        arc: 14,
      });
      K.heal(1.2, 1.95);
    },
  ),
  'leaf-blade': ofPieces(
    1.6,
    1132,
    [
      [0.1, 'typeGrass'],
      [0.52, 'cut'],
    ],
    () => {
      K.dk(0.4);
      K.run(0.1, 0.36, 1, 1.35, { arc: 24 });
      K.strike('hoja', 'planta', 0.28, 0.48, { r: 30, q: -1, dist: 90, face: 2.4, tail: 0 });
      K.cuts('planta', { t0: 0.46, L: 80, w: 24, q: 0.8, c: 22, len: 0.4 });
      K.hit(0.52, 'planta', { star: 0, flash: 0.25, ring: 80, n: 8 });
      K.shots('hoja', 'planta', {
        w: 'D',
        to: 'D',
        n: 8,
        t0: 0.55,
        gap: 0.02,
        fl: 0.5,
        spr: 170,
        arc: 40,
        r: 7,
        spin: 9,
        pop: 0,
      });
    },
  ),
  'leaf-storm': ofPieces(
    2.4,
    1269,
    [
      [0.05, 'typeGrass'],
      [0.89, 'volley'],
      [1.02, 'volley'],
      [1.7, 'explosion'],
    ],
    () => {
      K.dk(0.6);
      K.orbit('hoja', 'planta', {
        n: 14,
        R: 70,
        spd: 12,
        r: 9,
        rise: 1,
        t0: 0.05,
        t1: 0.75,
        spin: 6,
      });
      K.winds('planta', { n: 9, t0: 0.6, t1: 2, w: 3, amp: 14 });
      K.shots('hoja', 'planta', {
        n: 46,
        t0: 0.55,
        gap: 0.026,
        fl: 0.34,
        spr: 150,
        r: 12,
        arc: 60,
        spin: 14,
        pop: 0.5,
      });
      K.tornado('planta', { t0: 0.85, t1: 2.15, k: 'hoja', r: 9, R1: 84 });
      K.quake(0.9, 2, 4);
      K.hit(1.7, 'planta', { R: 140, n: 26, flash: 0.5, ring: 120, shake: 9 });
    },
  ),
  'leech-seed': ofPieces(
    2.1,
    1406,
    [
      [0.1, 'typeGrass'],
      [0.52, 'volley'],
      [0.72, 'volley'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.25);
      K.shots('semilla', 'arena', {
        n: 3,
        t0: 0.1,
        gap: 0.1,
        fl: 0.42,
        arc: 90,
        r: 9,
        spr: 60,
        spin: 8,
        pop: 0.5,
      });
      for (let j = 0; j < 5; j++) {
        const u = out(span(t, 0.7 + j * 0.05, 1.1 + j * 0.05)) * (1 - span(t, 1.85, 2.1)),
          P: Point[] = [];
        for (let i = 0; i <= 14; i++) {
          const v = (i / 14) * u,
            q = v * 7 + j * 1.3;
          P.push([D.x + Math.cos(q) * (52 - v * 16), D.foot - 4 - v * D.h * 0.85]);
        }
        if (u) {
          K.ln(P, 4, 'planta', 1, j % 2);
          K.gl('hoja', ...P[14], 8 * u, j, 'planta');
        }
      }
      K.tint('D', 'planta', 0.35, 0.9, 1.9);
      K.drain('cura', { n: 6, t0: 1.15, t1: 1.5, r: 6 });
    },
  ),
  'mega-drain': ofPieces(
    1.9,
    1543,
    [
      [0.1, 'typeGrass'],
      [0.5, 'impact'],
      [1.15, 'healing'],
    ],
    () => {
      K.dk(0.4);
      K.rings('planta', { w: 'D', t0: 0.15, n: 3, R0: 90, R1: 24, gap: 0.12 });
      K.tint('D', 'planta', 0.5, 0.3, 1.4);
      K.hit(0.5, 'planta', { star: 0, ring: 0, push: 6 });
      K.drain('planta', { n: 15, t0: 0.5, t1: 1.15, r: 8, arc: 36 });
      K.heal(1.15, 1.85);
    },
  ),
  'petal-blizzard': ofPieces(
    2.1,
    1804,
    [
      [0.1, 'typeGrass'],
      [1.2, 'impact'],
    ],
    () => {
      K.dk(0.4);
      K.wash('hada', 0.12, 0.2, 1.9);
      K.winds('hada', { n: 8, t0: 0.2, t1: 1.7, w: 3, amp: 18 });
      for (const k of [0, 1])
        K.rain('petalo', k ? 'hada' : 'rosa', {
          w: 'all',
          n: 44,
          t0: 0.1 + k * 0.1,
          t1: 1.6,
          r: 8,
          slant: 230,
          spin: 8,
          fl: 0.6,
          pop: 0,
        });
      K.blink(0.7, 1.7, 9);
      K.hit(1.2, 'hada', { R: 110, n: 18, ring: 100 });
    },
  ),
  'petal-dance': ofPieces(
    2.4,
    1848,
    [
      [0.1, 'typeGrass'],
      [0.9, 'impact'],
      [1.3, 'impact'],
      [1.7, 'impact'],
    ],
    () => {
      K.dk(0.45);
      K.spin(0.1, 0.5, 1);
      K.hop(0.5, 0.75);
      K.spin(0.75, 1.15, 1);
      K.orbit('petalo', 'hada', { n: 12, R: 76, spd: 7, r: 10, spin: 5, t1: 1.5, rise: 1 });
      K.orbit('flor', 'rosa', { n: 5, R: 54, spd: -6, r: 10, t1: 1.4 });
      for (const T of [0.6, 1, 1.4]) {
        K.shots('petalo', 'hada', {
          n: 9,
          t0: T - 0.1,
          gap: 0.02,
          fl: 0.36,
          spr: 90,
          r: 9,
          arc: 50,
          spin: 10,
          pop: 0.5,
        });
        K.hit(T + 0.3, 'hada', { star: 34, R: 70, n: 8, ring: 70 });
      }
    },
  ),
  'power-whip': ofPieces(
    1.9,
    1954,
    [
      [0.1, 'typeGrass'],
      [0.72, 'quake'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.5);
      // How far and at which angle the other one is, next to the scene of the design
      const [dx, dy] = [Math.abs(D.x - A.x), D.y - A.y],
        far = Math.hypot(dx, dy) / Math.hypot(252, 80),
        turned = Math.atan2(dy, dx) - Math.atan2(-80 * z, 252),
        w = inn(span(t, 0.1, 0.72)),
        off = span(t, 1, 1.3);
      if (off < 1) {
        const q = mix(-2.7, -0.32 + turned, w),
          P: Point[] = [];
        for (let i = 0; i <= 18; i++) {
          const v = i / 18,
            L = 300 * far * v,
            Q = q + (1 - w) * v * 1.4 - 0.25 * Math.sin(v * 3) * (1 - w);
          P.push([A.x + 20 * z + z * Math.cos(Q) * L, A.y - 10 + Math.sin(Q) * L * 0.95]);
        }
        K.ln(P, 11 * (1 - off), 'planta');
        for (let i = 4; i < 18; i += 3) K.gl('hoja', ...P[i], 8 * (1 - off), i, 'planta');
      }
      K.lean(0.5, 0.9, 0.3);
      K.hit(0.72, 'planta', { R: 120, n: 26, star: 72, ring: 100, flash: 0.5, shake: 9, push: 18 });
      K.cracks('planta', 0.74, 1.5);
      K.shots('hoja', 'planta', {
        w: 'D',
        n: 10,
        t0: 0.74,
        gap: 0.01,
        fl: 0.5,
        spr: 190,
        arc: 50,
        r: 7,
        spin: 8,
        pop: 0,
      });
    },
  ),
  'razor-leaf': ofPieces(
    1.6,
    2091,
    [
      [0.1, 'typeGrass'],
      [0.52, 'cut'],
      [0.68, 'cut'],
      [0.84, 'cut'],
    ],
    () => {
      K.dk(0.25);
      K.shots('hoja', 'planta', {
        n: 9,
        t0: 0.15,
        gap: 0.07,
        fl: 0.34,
        r: 11,
        spr: 60,
        arc: 40,
        spin: 16,
        pop: 0.5,
      });
      for (const i of [0, 1, 2])
        K.cuts('planta', { t0: 0.52 + i * 0.16, L: 34, w: 9, q: 0.5 + i, c: 6 });
    },
  ),
  'seed-bomb': ofPieces(
    1.8,
    2197,
    [
      [0.1, 'typeGrass'],
      [0.58, 'volley'],
      [0.74, 'volley'],
      [0.9, 'impact'],
    ],
    () => {
      K.dk(0.35);
      K.shots('semilla', 'planta', {
        n: 3,
        t0: 0.12,
        gap: 0.16,
        fl: 0.46,
        arc: 110,
        r: 17,
        spr: 60,
        spin: 6,
        pop: 0,
      });
      [0.58, 0.74, 0.9].forEach((T, i) =>
        K.hit(T, 'planta', {
          w: [K.pos('D')[0] + (i - 1) * 24, K.pos('D')[1] + (i % 2) * 20],
          R: 74,
          n: 14,
          star: 40,
          ring: 60,
          shake: 6,
        }),
      );
      K.blink(0.58, 1.3, 10);
    },
  ),
  'sleep-powder': ofPieces(1.9, 2427, [[0.1, 'typeGrass']], () => {
    K.dk(0.3);
    K.clouds('aural', { t0: 0.3, t1: 1.8, n: 10, W: 110, H: 60, r: 13, from: 'M' });
    K.rain('brillo', 'aural', { n: 26, t0: 0.3, t1: 1.3, r: 4, slant: 10, fl: 0.7, h: 60, pop: 0 });
    K.icon('zeta', 'aural', 1, 1.85, { r: 12, dx: 26, dy: -48, mode: 'float' });
    K.lean(1, 1.85, -0.14, 'D');
  }),
  'solar-beam': ofPieces(
    2.6,
    2502,
    [
      [0.25, 'charge'],
      [1.1, 'typeGrass'],
      [1.25, 'explosion'],
      [2, 'impact'],
    ],
    (_t, _s, A) => {
      K.dk(0.55);
      K.gather('oro', 0.05, 1, { R: 150, n: 36, r: 4 });
      for (let i = 0; i < 5; i++) {
        const e = K.env(0.1, 1.05);
        K.ln(
          [
            [A.x - 80 + i * 40, -10],
            [A.x, A.y],
          ],
          3,
          'oro',
          e * 0.5,
          1,
        );
      }
      K.tint('A', 'oro', 0.6, 0.4, 1.15);
      K.rings('oro', { t0: 0.3, n: 3, R0: 100, R1: 16, gap: 0.2 });
      K.beam('planta', 1.1, 2.1, { w: 26, over: 130, amp: 3 });
      K.beam('oro', 1.14, 2.05, { w: 14, over: 130, amp: 2 });
      K.flash(1.1, 0.6);
      K.quake(1.1, 2.1, 6);
      K.hit(1.25, 'planta', { R: 140, n: 26, star: 0, ring: 120 });
      K.hit(2, 'oro', { R: 120, n: 20, ring: 100 });
    },
  ),
  spore: ofPieces(2, 2484, [[0.1, 'typeGrass']], (t, _s, A, D) => {
    K.dk(0.35);
    for (let i = 0; i < 24; i++) {
      const u = (t - 0.1 - i * 0.025) / 0.95;
      if (u > 0 && u < 1)
        K.gl(
          'bola',
          mix(A.x, D.x, u) + Math.sin(u * 9 + i) * 12,
          mix(A.y - 40, D.y, u) - Math.sin(u * Math.PI) * (50 + 40 * rnd(i)),
          5 + 3 * rnd(i + 3),
          0,
          i % 2 ? 'luz' : 'planta',
        );
    }
    K.clouds('planta', { t0: 0.85, t1: 1.95, n: 9, W: 100, H: 50, r: 11 });
    K.icon('zeta', 'planta', 1.15, 1.95, { r: 13, dx: 28, dy: -46, mode: 'float' });
    K.tint('D', 'planta', 0.3, 0.9, 1.9);
    K.lean(1.1, 1.95, -0.16, 'D');
  }),
  'stun-spore': ofPieces(1.9, 2776, [[0.1, 'typeGrass']], () => {
    K.dk(0.3);
    K.clouds('oro', { t0: 0.25, t1: 1.7, n: 10, W: 110, H: 60, r: 12, from: 'M' });
    K.rain('bola', 'oro', { n: 24, t0: 0.2, t1: 1.2, r: 4, fl: 0.7, slant: 0, h: 60, pop: 0 });
    K.crackle(0.9, 1.75, { n: 4, R: 40 });
    K.sway(0.95, 1.6, 2.5, 60, 'D');
  }),
  synthesis: ofPieces(
    2.1,
    2882,
    [
      [0.1, 'typeGrass'],
      [1.1, 'healing'],
    ],
    (t, _s, A) => {
      K.dk(0.05);
      const e = K.env(0.1, 1.9, 0.4, 0.3);
      for (let i = 0; i < 6; i++)
        K.ln(
          [
            [A.x + 110 + i * 14, -10],
            [A.x - 50 + i * 22, A.foot],
          ],
          5,
          'oro',
          e * (0.3 + 0.2 * Math.sin(t * 4 + i)),
          i % 2,
        );
      K.gl('hoja', A.x - 16, A.y - 76, 13 * e, -0.6, 'planta');
      K.gl('hoja', A.x + 16, A.y - 76, 13 * e, 0.6, 'planta');
      K.rise('brillo', 'oro', { n: 12, t0: 0.4, r: 6 });
      K.lz('A', 'oro', 130, e);
      K.heal(1.1, 2.05);
    },
  ),
  'vine-whip': ofPieces(
    1.5,
    3019,
    [
      [0.1, 'typeGrass'],
      [0.32, 'impact'],
      [0.62, 'impact'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.2);
      for (const [T, v] of [
        [0.12, -1],
        [0.42, 1],
      ]) {
        const u = out(span(t, T, T + 0.2)),
          b = span(t, T + 0.26, T + 0.46);
        if (u <= 0 || b >= 1) continue;
        const P: Point[] = [],
          [x, y] = K.pos('A');
        for (let i = 0; i <= 16; i++) {
          const w = (i / 16) * u * (1 - b);
          P.push([
            mix(x, D.x + 14 * z, w),
            mix(y - 20, D.y + v * 14, w) + v * Math.sin(w * Math.PI) * 58,
          ]);
        }
        K.ln(P, 5, 'planta');
        K.hit(T + 0.2, 'planta', { n: 0, star: 30, ring: 36, sp: 10, push: 8, shake: 3 });
      }
    },
  ),
  'wood-hammer': ofPieces(
    2.1,
    3218,
    [
      [0.1, 'typeGrass'],
      [0.8, 'quake'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.5);
      K.run(0.15, 0.5, 1.3, 1.7, { arc: 50 });
      const q = mix(-2, 0, inn(span(t, 0.5, 0.8))),
        e = span(t, 0.2, 0.4) * (1 - span(t, 1.05, 1.25));
      if (e) {
        const X = D.x,
          Y = D.foot;
        K.ln(
          [
            [X - 90 * z, Y - 6],
            [X - 90 * z + Math.cos(q) * 78 * z, Y - 6 + Math.sin(q) * 78 - 40],
          ],
          15 * e,
          'lodo',
        );
        const hx = X - 90 * z + Math.cos(q) * 88 * z,
          hy = Y - 46 + Math.sin(q) * 88;
        K.ln(
          [
            [hx - 4, hy - 26],
            [hx + 4, hy + 26],
          ],
          30 * e,
          'lodo',
        );
        K.gl('hoja', hx, hy - 32, 12 * e, q, 'planta');
      }
      K.hit(0.8, 'lodo', {
        R: 120,
        n: 24,
        star: 78,
        sp: 24,
        ring: 110,
        flash: 0.5,
        shake: 10,
        push: 16,
      });
      K.cracks('lodo', 0.8, 1.7);
      K.spikes('hoja', 'planta', { t0: 0.84, n: 9, h: 18, W: 150 });
      K.sparks(1.75, A.x, A.y, { n: 12, R: 60, c: 'lodo' });
      if (t > 1.72) K.sway(1.72, 2.05, 3, 60);
    },
  ),
  'worry-seed': ofPieces(
    1.8,
    3324,
    [
      [0.1, 'typeGrass'],
      [0.62, 'volley'],
    ],
    () => {
      K.dk(0.3);
      K.shots('semilla', 'veneno', { n: 1, t0: 0.12, fl: 0.5, arc: 80, r: 13, spin: 7, spr: 0 });
      K.icon('ojo', 'veneno', 0.75, 1.7, { r: 17, dy: -62 });
      K.orbit('duda', 'veneno', { w: 'D', n: 3, R: 56, r: 9, t0: 0.8, t1: 1.75, sq: 0.4 });
      K.tint('D', 'veneno', 0.35, 0.7, 1.7);
      K.sway(0.8, 1.6, 2, 34, 'D');
    },
  ),
  'solar-beam:1': ofPieces(
    1.6,
    1468,
    [
      [0.1, 'charge'],
      [0.3, 'typeGrass'],
    ],
    (t, _s, A) => {
      K.dk(0.4 * (1 - span(t, 1.2, 1.6)) + 0.0001, 9);
      solar(span(t, 0.1, 0.8), t, A);
      K.rings('oro', { t0: 0.25, n: 3, R0: 110, R1: 18, gap: 0.22 });
      K.gl('hoja', A.x - 16, A.y - 76, 13 * K.env(0.2, 1.5), -0.6, 'planta');
      K.gl('hoja', A.x + 16, A.y - 76, 13 * K.env(0.2, 1.5), 0.6, 'planta');
    },
  ),
  'solar-beam:wait': ofPieces(2, 1760, [], (t, _s, A) => {
    solar(1, t, A);
  }),
  'solar-beam:2': ofPieces(
    1.9,
    1742,
    [
      [0.3, 'typeGrass'],
      [0.34, 'explosion'],
      [1.25, 'impact'],
    ],
    (t, _s, A) => {
      K.dk(0.6);
      solar(1 - span(t, 0.15, 0.35), t, A);
      K.rings('oro', { t0: 0.02, n: 1, R0: 90, R1: 10, len: 0.28 });
      K.flash(0.32, 0.6);
      K.beam('planta', 0.32, 1.35, { w: 26, over: 130, amp: 3 });
      K.beam('oro', 0.36, 1.3, { w: 14, over: 130, amp: 2 });
      K.quake(0.32, 1.35, 6);
      K.hit(0.47, 'planta', { R: 140, n: 26, star: 0, ring: 120 });
      K.hit(1.25, 'oro', { R: 120, n: 20, ring: 100 });
    },
  ),
  'solar-beam:sun': ofPieces(
    2.1,
    1941,
    [
      [0, 'charge'],
      [0.56, 'typeGrass'],
      [0.6, 'explosion'],
      [1.45, 'impact'],
    ],
    (t, _s, A) => {
      K.dk(0.4);
      K.wash('oro', 0.16, 0.05, 1.9);
      solar(K.env(0.02, 0.6, 0.15, 0.15), t, A);
      K.flash(0.58, 0.6);
      K.beam('planta', 0.58, 1.55, { w: 27, over: 130, amp: 3 });
      K.beam('oro', 0.62, 1.5, { w: 16, over: 130, amp: 2 });
      K.quake(0.58, 1.55, 6);
      K.hit(0.73, 'planta', { R: 140, n: 26, star: 0, ring: 120 });
      K.hit(1.45, 'oro', { R: 120, n: 20, ring: 100 });
    },
  ),
  'petal-dance:n': ofPieces(
    1.8,
    3691,
    [
      [0, 'typeGrass'],
      [0.58, 'impact'],
      [0.88, 'impact'],
      [1.18, 'impact'],
    ],
    () => {
      K.dk(0.4);
      K.spin(0.05, 0.5, 1);
      K.orbit('petalo', 'hada', { n: 16, R: 82, spd: 9, r: 10, spin: 5, t0: 0, t1: 1.2, rise: 1 });
      for (const T of [0.3, 0.6, 0.9]) {
        K.shots('petalo', T === 0.6 ? 'rosa' : 'hada', {
          n: 11,
          t0: T - 0.1,
          gap: 0.015,
          fl: 0.34,
          spr: 100,
          r: 9,
          arc: -30,
          spin: 10,
          pop: 0.5,
        });
        K.hit(T + 0.28, 'hada', { star: 36, R: 76, n: 9, ring: 76 });
      }
    },
  ),
};

export default MOVES;
