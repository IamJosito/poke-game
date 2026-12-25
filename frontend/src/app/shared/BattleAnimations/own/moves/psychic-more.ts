import type { OwnMove } from '../frame';
import { inn, mix, out, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { SCENERIES } from '../scenery';
import { X } from '../shortcuts';
import { resting } from './turns-more';

type Point = [x: number, y: number];

export default {
  barrier: ofPieces(
    1.7,
    354,
    [
      [0.1, 'barrier'],
      [0.22, 'barrier'],
      [0.34, 'barrier'],
      [0.85, 'statRiseHigh'],
    ],
    () => {
      K.dk(0.3);
      for (const [d, T] of [
        [46, 0.1],
        [60, 0.22],
        [74, 0.34],
      ])
        K.wall('psi', T, 1.55, { rows: 3, d, k: 'gema', r: 13 });
      X.up(2, 'metal', 0.85, 1.6);
    },
  ),
  'eerie-spell': ofPieces(
    1.9,
    4862,
    [
      [0.1, 'typePsychic'],
      [0.9, 'impact'],
    ],
    (t, _s, A) => {
      K.dk(0.75);
      for (const [R1, d, p1] of [
        [64, 1, 'veneno'],
        [44, -1, 'psi'],
      ] as const) {
        const q = K.env(0.1, 1.2);
        K.ln(X.arc(A.x, A.foot - 6, R1, 0, TAU, 0.3), 3 * q, p1);
        for (let i = 0; i < 5; i++)
          K.gl(
            (['ojo', 'luna', 'gema', 'estrella', 'cruz'] as const)[i],
            A.x + Math.cos(i * 1.257 + t * 2 * d) * R1,
            A.foot - 6 + Math.sin(i * 1.257 + t * 2 * d) * R1 * 0.3,
            8 * q,
            0,
            p1,
          );
      }
      K.jet('veneno', { t0: 0.4, t1: 1.1, n: 34, amp: 22, r1: 14 });
      K.hit(0.9, 'veneno', { R: 105, n: 18, star: 44, ring: 90 });
      K.icon('calavera', 'psi', 0.95, 1.7, { r: 16, dy: -58 });
    },
  ),
  'esper-wing': ofPieces(
    1.8,
    5242,
    [
      [0.1, 'typePsychic'],
      [0.6, 'cut'],
      [0.88, 'cut'],
      [1.15, 'statRise'],
    ],
    (_t, _s, A) => {
      K.dk(0.5);
      const q = K.env(0.05, 0.8, 0.2, 0.1);
      for (const k of [-1, 1])
        K.gl('ala', A.x + k * 58, A.y - 20, 38 * q, k * 0.3, 'psi', 0.8, 1, k);
      [
        [0.6, 0.7],
        [0.72, 2.4],
        [0.84, 1.5],
      ].forEach(([T, Q], i) =>
        K.cuts(i % 2 ? 'aural' : 'psi', { t0: T, q: Q, L: 80 + i * 10, w: 17, c: 24 }),
      );
      K.hit(0.66, 'psi', { star: 40, n: 6 });
      K.hit(0.88, 'rosa', { star: 60, n: 14, ring: 100, R: 110 });
      X.up(1, 'aural', 1.15, 1.75);
    },
  ),
  'expanding-force': ofPieces(
    2,
    4712,
    [
      [0.1, 'typePsychic'],
      [0.9, 'explosion'],
    ],
    (t, s, A) => {
      K.dk(0.6);
      for (let i = 0; i < 4; i++) {
        const u = span(t, 0.15 + i * 0.14, 0.95 + i * 0.14);
        if (u > 0 && u < 1) {
          const k = 1 - u;
          K.ln(
            X.arc(A.x, A.y, 30 + 380 * out(u), 0, TAU, 0.62, 40),
            8 * k + 1,
            i % 2 ? 'rosa' : 'psi',
            k + 0.2,
            i % 2,
          );
        }
      }
      s.wobble = 2.6 * K.env(0.3, 1.5);
      K.hit(0.9, 'psi', { R: 130, n: 20, star: 54, ring: 0, push: 18, shake: 8 });
    },
  ),
  'freezing-glare': ofPieces(
    1.8,
    4818,
    [
      [0.1, 'typePsychic'],
      [0.6, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.7);
      for (const k of [-1, 1]) {
        K.gl('ojo', A.x + k * 18, A.y - 78, 15 * K.env(0.05, 1.2), k * 0.25, 'aural');
        const f = K.env(0.42, 1.1, 0.06, 0.2);
        if (f > 0)
          K.ln(
            [
              [A.x + k * 18, A.y - 78],
              [D.x + k * 12, D.y],
            ],
            6 * f,
            k > 0 ? 'hielo' : 'psi',
          );
      }
      K.hit(0.6, 'hielo', { star: 46, n: 0, ring: 80, sp: 18 });
      for (let i = 0; i < 7; i++) {
        const q = (i / 7) * TAU;
        K.gl(
          'cristal',
          D.x + Math.cos(q) * 40,
          D.y + Math.sin(q) * 38,
          22 * out(span(t, 0.7 + i * 0.03, 0.9 + i * 0.03)) * (1 - span(t, 1.45, 1.6)),
          q + 1.57,
          i % 2 ? 'rosa' : 'hielo',
        );
      }
    },
  ),
  'glitzy-glow': ofPieces(
    1.9,
    4314,
    [
      [0.1, 'typePsychic'],
      [0.85, 'impact'],
      [0.95, 'barrier'],
    ],
    () => {
      K.dk(0.5);
      K.shots('brillo', 'rosa', {
        n: 14,
        t0: 0.15,
        gap: 0.045,
        fl: 0.5,
        r: 13,
        arc: 34,
        spr: 90,
        spin: 4,
      });
      K.shots('estrella', 'psi', {
        n: 7,
        t0: 0.2,
        gap: 0.08,
        fl: 0.5,
        r: 10,
        arc: -20,
        spr: 70,
        spin: 4,
      });
      K.hit(0.85, 'rosa', { R: 110, n: 18, star: 52, ring: 100 });
      K.wall('oro', 0.95, 1.8, { rows: 2, k: 'brillo', r: 14, d: 58 });
    },
  ),
  'guard-split': ofPieces(1.8, 2533, [[0.1, 'typePsychic']], (t, s, A, D) => {
    K.dk(0.35);
    for (const [w, k] of [
      ['A', 1],
      ['D', -1],
    ] as const) {
      const [x, q] = K.pos(w);
      K.icon('escudo', 'aural', 0.05, 0.75, { w, r: 24 });
      const C: Point = [mix(A.x, D.x, 0.5), (80 * s.h) / 238],
        u = soft(span(t, 0.45, 0.8)),
        v1 = soft(span(t, 0.9, 1.25));
      if (u > 0 && u < 1) K.gl('escudo', mix(x, C[0] + k * -8, u), mix(q, C[1], u), 20, 0, 'aural');
      if (v1 > 0 && t < 1.65)
        K.gl(
          'escudo',
          mix(C[0], x, v1),
          mix(C[1], q, v1),
          18 * (1 - span(t, 1.45, 1.65)),
          0,
          'luz',
        );
    }
    K.hit(0.82, 'aural', {
      w: [mix(A.x, D.x, 0.5), (80 * s.h) / 238],
      n: 0,
      star: 40,
      ring: 70,
      push: 0,
      shake: 1,
    });
  }),
  'heal-block': ofPieces(1.7, 1817, [[0.1, 'typePsychic']], (t, _s, _A, D) => {
    K.dk(0.45);
    K.icon('mas', 'cura', 0.1, 1.5, { r: 26, dy: -6 });
    for (let i = 0; i < 6; i++) {
      const q = (i / 6) * TAU + t;
      K.gl(
        'eslabon',
        D.x + Math.cos(q) * 46 * (2 - out(span(t, 0.3, 0.6))),
        D.y + Math.sin(q) * 40 * (2 - out(span(t, 0.3, 0.6))),
        12 * K.env(0.3, 1.5),
        q,
        'psi',
      );
    }
    K.ln(
      [
        [D.x - 28, D.y - 34],
        [D.x + 28, D.y + 22],
      ],
      8 * K.env(0.65, 1.55, 0.06, 0.15),
      'rojo',
    );
    K.hit(0.68, 'psi', { n: 0, star: 34, ring: 60, sp: 10 });
  }),
  'heart-stamp': ofPieces(
    1.6,
    3218,
    [
      [0.1, 'typePsychic'],
      [0.58, 'punch'],
    ],
    () => {
      K.dk(0.25);
      X.R(0.56, { arc: 34 });
      K.strike('corazon', 'hada', 0.36, 0.58, { r: 32, q: -1.57, dist: 100 });
      K.hit(0.58, 'hada', { star: 44, n: 0, ring: 70, sp: 12, shake: 6 });
      K.icon('corazon', 'hada', 0.62, 1.4, { r: 20, dy: -6 });
    },
  ),
  'heart-swap': ofPieces(1.9, 2091, [[0.1, 'typePsychic']], (t) => {
    K.dk(0.45);
    const u = soft(span(t, 0.3, 1.1)),
      w = K.env(0.05, 1.6);
    for (const [P, Q, p1, k] of [
      [K.pos('A'), K.pos('D'), 'rojo', -1],
      [K.pos('D'), K.pos('A'), 'aural', 1],
    ] as const)
      K.gl(
        'corazon',
        mix(P[0], Q[0], u),
        mix(P[1], Q[1], u) + k * Math.sin(u * Math.PI) * 58,
        24 * w * (1 + 0.14 * Math.sin(t * 16)),
        0,
        p1,
      );
    for (const w1 of ['A', 'D'] as const) K.rings('hada', { w: w1, t0: 1.1, n: 3 });
  }),
  'hyperspace-hole': ofPieces(
    2,
    3479,
    [
      [0.1, 'typePsychic'],
      [0.92, 'heavyBlow'],
    ],
    (t) => {
      K.dk(0.7);
      for (const [w, a0, b0] of [
        ['A', 0.08, 0.85],
        ['D', 0.55, 1.6],
      ] as const) {
        const [x, q] = K.pos(w),
          k = K.env(a0, b0, 0.25, 0.2);
        K.gl('bola', x, q, 42 * k, 0, 'oscuro', 1, 1);
        for (let i = 0; i < 3; i++)
          K.ln(
            X.arc(x, q, (46 + i * 7) * k, t * 6 + i * 2, t * 6 + i * 2 + 4.4, 0.8),
            4,
            (['psi', 'oro', 'aural'] as const)[i],
            1,
            i,
          );
      }
      K.strike('puno', 'psi', 0.72, 0.92, { r: 38, q: -0.8, dist: 30, hold: 0.3 });
      K.hit(0.92, 'psi', { R: 130, n: 22, star: 70, ring: 110, flash: 0.4, shake: 9 });
    },
  ),
  instruct: ofPieces(1.8, 3673, [[0.1, 'typePsychic']], (t, _s, _A, D, z) => {
    K.dk(0.35);
    K.icon('mano', 'psi', 0.1, 0.7, { w: 'A', r: 20, dx: z * 40, dy: -40 });
    K.drain('psi', { from: 'A', to: 'D', k: 'aviso', n: 3, t0: 0.3, t1: 0.55, r: 13, arc: 40 });
    const q = K.env(0.75, 1.7);
    K.ln(X.arc(D.x, D.y - 60, 20, t * 7, t * 7 + 4.8), 5 * q, 'psi');
    K.gl(
      'flecha',
      D.x + Math.cos(t * 7 + 4.8) * 20,
      D.y - 60 + Math.sin(t * 7 + 4.8) * 20,
      9 * q,
      t * 7 + 4.8 + Math.PI,
      'psi',
    );
    K.tint('D', 'psi', 0.4, 0.8, 1.6);
  }),
  'lumina-crash': ofPieces(
    2,
    5715,
    [
      [0.1, 'typePsychic'],
      [0.93, 'explosion'],
      [1.3, 'statFallLow'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.65);
      for (let i = 0; i < 9; i++) {
        const q = (i / 9) * TAU + t * 2,
          u = inn(span(t, 0.5, 0.93));
        if (t < 0.94)
          K.gl(
            'gema',
            D.x + Math.cos(q) * mix(130, 6, u),
            D.y - 20 + Math.sin(q) * mix(90, 6, u),
            14 * out(span(t, 0.1 + i * 0.03, 0.3 + i * 0.03)),
            q,
            (['rojo', 'oro', 'cura', 'aural', 'psi', 'rosa'] as const)[i % 6],
          );
      }
      K.hit(0.93, 'luz', { R: 140, n: 0, star: 84, ring: 140, sp: 30, flash: 0.7, shake: 9 });
      K.rings('rosa', { w: 'D', t0: 0.95, n: 3, R1: 130 });
      X.down(2, 'rosa', 1.3, 1.92);
    },
  ),
  'lunar-blessing': ofPieces(
    2,
    5503,
    [
      [0.1, 'typePsychic'],
      [0.9, 'healing'],
    ],
    (_t, s, A) => {
      K.dk(0.65);
      K.gl('luna', s.w / 2, (46 * s.h) / 238, 34 * K.env(0.08, 1.85, 0.3, 0.3), 0, 'luz');
      for (let i = 0; i < 5; i++)
        K.ln(
          [
            [s.w / 2, (46 * s.h) / 238],
            [A.x - 50 + i * 25, A.foot],
          ],
          7,
          i % 2 ? 'aural' : 'luz',
          0.4 * K.env(0.3, 1.7, 0.3, 0.3),
          1,
        );
      K.rings('aural', { t0: 0.6, n: 3 });
      K.rise('brillo', 'luz', { t0: 0.5, n: 12, r: 8 });
      K.heal(0.9, 1.95);
    },
  ),
  'lunar-dance': ofPieces(2.1, 2396, [[0.1, 'typePsychic']], (t, s, A) => {
    K.dk(0.7);
    K.gl('luna', A.x, A.y - 96, 26 * K.env(0.1, 1.9, 0.3, 0.3), 0, 'oro');
    K.lz([A.x, A.y - 90], 'luz', 150, K.env(0.1, 1.9));
    s.a.rot = Math.sin(t * 5) * 0.2 * K.env(0.1, 1.1);
    K.hop(0.2, 0.5, 16);
    K.hop(0.6, 0.9, 16);
    K.orbit('brillo', 'aural', { n: 9, R: 72, r: 10, t0: 0.1, t1: 1.6, rise: 1 });
    K.drain('luz', { from: 'A', to: [A.x, A.y - 96], n: 12, t0: 1, t1: 1.4, r: 7, arc: 10 });
    s.a.op = 1 - 0.8 * K.env(1.3, 2.05, 0.3, 0.12);
  }),
  'luster-purge': ofPieces(
    2,
    1194,
    [
      [0.05, 'typePsychic'],
      [0.85, 'explosion'],
      [1.3, 'statFall'],
    ],
    (_t, _s, A) => {
      K.dk(0.6);
      K.gather('luz', 0.05, 0.6, { R: 120, n: 34 });
      for (let i = 0; i < 13; i++) {
        const q = (i / 13) * TAU + 0.2,
          w = K.env(0.62, 1.4, 0.06, 0.4);
        K.ln(
          [
            [A.x + Math.cos(q) * 30, A.y + Math.sin(q) * 30],
            [A.x + Math.cos(q) * 400, A.y + Math.sin(q) * 300],
          ],
          7 * w,
          i % 2 ? 'aural' : 'luz',
          0.7,
          i % 2,
        );
      }
      K.hit(0.85, 'aural', { R: 130, star: 74, ring: 120, n: 16, flash: 0.7 });
      X.down(1, 'aural', 1.3, 1.95);
    },
  ),
  'magic-coat': ofPieces(1.8, 858, [[0.1, 'typePsychic']], (t, _s, A) => {
    K.dk(0.45);
    const q = K.env(0.1, 1.6, 0.3, 0.25);
    for (let i = 0; i < 9; i++)
      K.ln(
        [
          [A.x - 56 + i * 14, A.y - 62],
          [A.x - 70 + i * 17.5 + Math.sin(t * 5 + i) * 4, A.foot - 2],
        ],
        9 * q,
        i % 2 ? 'psi' : 'rosa',
        0.6,
        i % 3 ? 1 : 0,
      );
    K.shots('bola', 'rojo', { w: 'D', to: 'A', n: 1, t0: 0.5, fl: 0.3, r: 11, spr: 0, pop: 0 });
    K.shots('bola', 'psi', { w: 'A', to: 'D', n: 1, t0: 0.82, fl: 0.3, r: 11, spr: 0 });
    K.rings('rosa', { t0: 0.8, n: 2 });
  }),
  'magic-powder': ofPieces(1.7, 4482, [[0.1, 'typePsychic']], () => {
    K.dk(0.35);
    K.clouds('psi', { from: 'M', t0: 0.1, t1: 1.5, n: 12, r: 11, W: 110 });
    K.rain('brillo', 'rosa', { t0: 0.4, t1: 1.1, n: 18, r: 7, slant: 0, h: 60, fl: 0.5, pop: 0 });
    K.tint('D', 'psi', 0.6, 0.75, 1.6);
  }),
  'magic-room': ofPieces(2.1, 2913, [[0.1, 'typePsychic']], (t, s) => {
    K.dk(0.55);
    const q = K.env(0.1, 1.95, 0.4, 0.3);
    for (let i = 0; i < 6; i++)
      for (let k = 0; k < 3; k++) {
        K.gl(
          'hexa',
          ((40 + i * 86 + (k % 2) * 40) * s.w) / 512,
          ((40 + k * 80) * s.h) / 238,
          24 * q * out(span(t, 0.1 + (i + k) * 0.04, 0.5 + (i + k) * 0.04)),
          0,
          (i + k) % 2 ? 'rosa' : 'psi',
          0.5,
          1,
        );
      }
    for (const w of ['A', 'D'] as const) {
      K.icon('bayas', 'rojo', 0.5, 1.8, { w, r: 15, dy: -70 });
      const [x, k] = K.pos(w);
      K.ln(
        [
          [x - 16, k - 86],
          [x + 16, k - 54],
        ],
        5 * K.env(0.8, 1.8, 0.06, 0.15),
        'psi',
      );
    }
    K.wash('rosa', 0.12, 0.3, 1.9);
  }),
  meditate: ofPieces(
    1.6,
    248,
    [
      [0.1, 'typePsychic'],
      [0.85, 'statRise'],
    ],
    (_t, s, A) => {
      K.dk(0.4);
      s.a.y -= 14 * K.env(0.15, 1.5, 0.4, 0.3);
      K.rings('psi', { w: [A.x, A.foot - 4], t0: 0.1, n: 4, gap: 0.28, sq: 0.28, R1: 80 });
      K.gather('psi', 0.1, 1.1, { R: 80, n: 16 });
      X.up(1, 'rojo', 0.85, 1.52);
    },
  ),
  'miracle-eye': ofPieces(1.7, 1574, [[0.1, 'typePsychic']], (_t, _s, A, D) => {
    K.dk(0.6);
    K.icon('ojo', 'psi', 0.1, 1.5, { w: 'A', r: 32, dy: -70 });
    const q = K.env(0.45, 1.3);
    K.ln(
      [
        [A.x, A.y - 70],
        [D.x - 30, D.y - 50],
      ],
      2.4,
      'psi',
      q,
    );
    K.ln(
      [
        [A.x, A.y - 70],
        [D.x + 30, D.y + 50],
      ],
      2.4,
      'psi',
      q,
    );
    K.tint('D', 'psi', 0.5, 0.5, 1.5);
    K.icon('diana', 'rosa', 0.7, 1.6, { r: 22 });
  }),
  'mist-ball': ofPieces(
    1.9,
    1238,
    [
      [0.1, 'typePsychic'],
      [0.83, 'impact'],
      [1.25, 'statFall'],
    ],
    (t, _s, A, D) => {
      K.dk(0.45);
      for (let i = 0; i < 7; i++) {
        const u = span(t, 0.45, 0.82),
          x = mix(A.mx, D.x, u),
          q = mix(A.my, D.y, u) - Math.sin(u * Math.PI) * 24;
        if (t < 0.84)
          K.pf(
            x + Math.cos(i * 0.9 + t * 5) * 14,
            q + Math.sin(i * 0.9 + t * 5) * 12,
            15 * span(t, 0.1, 0.4),
            1,
            i % 2 ? 'hada' : 'luz',
          );
      }
      K.hit(0.83, 'hada', { R: 110, n: 0, star: 46, ring: 90, sp: 20 });
      K.rain('pluma', 'rosa', {
        t0: 0.85,
        t1: 1.3,
        n: 9,
        r: 9,
        h: 40,
        slant: 0,
        fl: 0.5,
        spin: 2,
        pop: 0,
      });
      K.clouds('hada', { t0: 0.85, t1: 1.8, n: 11, r: 15 });
      X.down(1, 'rosa', 1.25, 1.85);
    },
  ),
  'mystical-power': ofPieces(
    1.9,
    5229,
    [
      [0.1, 'typePsychic'],
      [0.82, 'impact'],
      [1.2, 'statRise'],
    ],
    (t, _s, A) => {
      K.dk(0.6);
      for (let i = 0; i < 3; i++)
        K.ln(
          X.arc(
            A.x,
            A.y - 86,
            18 + i * 8,
            t * 3 * (i % 2 ? -1 : 1),
            t * 3 * (i % 2 ? -1 : 1) + 5,
            1,
          ),
          3 * K.env(0.05 + i * 0.06, 1),
          (['psi', 'aural', 'oro'] as const)[i],
        );
      K.gl('ojo', A.x, A.y - 86, 13 * K.env(0.1, 1), 0, 'psi');
      K.ball('psi', 0.5, 0.82, { r: 22, k: 'espiral', spin: 14, tail: 6 });
      K.hit(0.82, 'psi', { R: 115, n: 20, star: 50, ring: 100 });
      X.up(1, 'rosa', 1.2, 1.85);
    },
  ),
  'photon-geyser': ofPieces(
    2.2,
    4239,
    [
      [0.1, 'typePsychic'],
      [0.65, 'explosion'],
    ],
    (_t, s, _A, D) => {
      K.dk(0.75);
      const f = K.env(0.55, 1.75, 0.12, 0.35);
      K.rings('oro', { w: [D.x, D.foot - 4], t0: 0.15, n: 3, R0: 110, R1: 20, sq: 0.3 });
      for (const [w, p1] of [
        [52, 'oro'],
        [30, 'luz'],
      ] as const)
        if (f > 0)
          K.ln(
            [
              [D.x, D.foot + 6],
              [D.x, -20],
            ],
            w * f,
            p1,
            0.8,
            w > 40,
          );
      K.rise('hexa', 'oro', { w: 'D', t0: 0.55, t1: 1.8, n: 14, r: 9, h: 200, W: 110, spin: 2 });
      K.hit(0.65, 'oro', {
        w: [D.x, D.foot - 10],
        a: -1.57,
        open: 1,
        R: 170,
        n: 30,
        star: 50,
        flash: 0.6,
        shake: 8,
      });
      s.d.y -= 18 * f;
    },
  ),
  'power-split': ofPieces(1.8, 2670, [[0.1, 'typePsychic']], (t, s, A, D) => {
    K.dk(0.35);
    for (const [w, k] of [
      ['A', 1],
      ['D', -1],
    ] as const) {
      const [x, q] = K.pos(w);
      K.icon('puno', 'rojo', 0.05, 0.75, { w, r: 22, fl: k });
      const C: Point = [mix(A.x, D.x, 0.5), (80 * s.h) / 238],
        u = soft(span(t, 0.45, 0.8)),
        v1 = soft(span(t, 0.9, 1.25));
      if (u > 0 && u < 1) K.gl('puno', mix(x, C[0], u), mix(q, C[1], u), 20, 0, 'rojo', 1, 0, k);
      if (v1 > 0 && t < 1.65)
        K.gl(
          'puno',
          mix(C[0], x, v1),
          mix(C[1], q, v1),
          17 * (1 - span(t, 1.45, 1.65)),
          0,
          'oro',
          1,
          0,
          k,
        );
    }
    K.crackle(0.75, 1, { w: [mix(A.x, D.x, 0.5), (80 * s.h) / 238], n: 5, R: 30 });
  }),
  'power-trick': ofPieces(1.7, 1985, [[0.1, 'typePsychic']], (t, _s, A) => {
    K.dk(0.35);
    const u = soft(span(t, 0.4, 0.95)),
      w = K.env(0.05, 1.55),
      Q = u * Math.PI;
    for (const [k, p1, f] of [
      ['espada', 'rojo', 0],
      ['escudo', 'aural', Math.PI],
    ] as const)
      K.gl(k, A.x + Math.cos(Q + f) * 62, A.y - 30 + Math.sin(Q + f) * 34, 22 * w, 0, p1);
    K.rings('psi', { t0: 0.9, n: 2 });
    K.spin(0.4, 0.95, 1);
  }),
  'prismatic-laser': ofPieces(
    2.3,
    4164,
    [
      [0.1, 'typePsychic'],
      [0.82, 'explosion'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.8);
      for (let i = 0; i < 6; i++) {
        const q = (i / 6) * TAU + t * 2.4,
          w = K.env(0.05, 0.9, 0.3, 0.1);
        K.gl(
          'gema',
          A.x + Math.cos(q) * 66,
          A.y - 24 + Math.sin(q) * 40,
          15 * w,
          q,
          (['rojo', 'oro', 'cura', 'aural', 'rosa', 'luz'] as const)[i],
        );
      }
      const f = K.env(0.68, 1.6, 0.06, 0.25);
      (['rojo', 'oro', 'cura', 'aural', 'psi', 'rosa', 'luz'] as const).forEach((k, i) => {
        if (f > 0)
          K.ln(
            [
              [A.mx, A.my],
              [D.x + z * 110, D.y - 24 + (i - 3) * 17 + Math.sin(t * 24 + i) * 3],
            ],
            9 * f,
            k,
          );
      });
      X.big(0.82, 'luz', { R: 175, star: 80, ring: 160, flash: 0.8 });
      K.quake(0.7, 1.5, 6);
    },
  ),
  psyblade: ofPieces(
    1.7,
    5728,
    [
      [0.1, 'typePsychic'],
      [0.56, 'cut'],
    ],
    () => {
      K.dk(0.5);
      X.R(0.62);
      for (let i = 0; i < 3; i++)
        K.cuts((['psi', 'aural', 'rosa'] as const)[i], {
          t0: 0.56 + i * 0.06,
          q: 1.1 + i * 0.5,
          L: 96,
          w: 13,
          c: 4,
        });
      K.hit(0.66, 'psi', { star: 56, n: 12, ring: 90, R: 100, sp: 18, shake: 7 });
    },
  ),
  'psychic-fangs': ofPieces(
    1.7,
    3965,
    [
      [0.1, 'typePsychic'],
      [0.62, 'bite'],
    ],
    (_t, s) => {
      K.dk(0.5);
      X.R(0.58);
      K.jaws('psi', 0.38, 0.62, { r: 50 });
      K.hit(0.62, 'psi', { R: 105, n: 18, star: 54, ring: 80, shake: 8 });
      K.shots('carta', 'aural', {
        w: 'D',
        to: 'D',
        n: 9,
        t0: 0.64,
        gap: 0.01,
        fl: 0.5,
        spr: 180,
        arc: 40,
        r: 10,
        spin: 8,
        pop: 0,
      });
      s.wobble = 2 * K.env(0.6, 1.1);
    },
  ),
  'psychic-noise': ofPieces(
    1.8,
    6157,
    [
      [0.1, 'typePsychic'],
      [0.75, 'impact'],
    ],
    (_t, s, _A, D) => {
      K.dk(0.45);
      K.waves('psi', { t0: 0.12, n: 7, gap: 0.11, r1: 60, wob: 10 });
      K.shots('cruz', 'rosa', { n: 6, t0: 0.2, gap: 0.12, fl: 0.45, r: 10, spr: 100, spin: 6 });
      K.sway(0.6, 1.5, 4, 60, 'D');
      K.hit(0.75, 'psi', { star: 36, n: 8 });
      K.icon('mas', 'cura', 0.95, 1.65, { r: 14, dy: -60 });
      K.ln(
        [
          [D.x - 16, D.y - 76],
          [D.x + 16, D.y - 44],
        ],
        5 * K.env(1.1, 1.65, 0.06, 0.12),
        'rojo',
      );
      s.wobble = 2 * K.env(0.5, 1.4);
    },
  ),
  'psychic-terrain': ofPieces(2.1, 3616, [[0.1, 'typePsychic']], (_t, _s, A) => {
    K.dk(0.4);
    K.sky(SCENERIES.psychic, K.env(0.15, 2, 0.5, 0.4));
    K.rings('psi', { w: [A.x, A.foot], t0: 0.1, n: 3, sq: 0.28, R1: 260, len: 0.8 });
  }),
  'psycho-boost': ofPieces(
    2.2,
    1468,
    [
      [0.05, 'typePsychic'],
      [0.98, 'explosion'],
      [1.55, 'statFallLow'],
    ],
    (t, s, A, D) => {
      K.dk(0.75);
      K.gather('psi', 0.05, 0.8, { R: 150, n: 40 });
      K.ball('psi', 0.72, 0.98, { r: 32, grow: 0.6, tail: 0, k: 'bola' });
      if (t < 0.98 && t > 0.2)
        for (let i = 0; i < 3; i++) {
          const u = inn(span(t, 0.72, 0.98)),
            x = mix(A.mx, D.x, u),
            q = mix(A.my, D.y, u);
          K.ln(
            X.arc(x, q, 42 + i * 8, t * 9 + i * 2, t * 9 + i * 2 + 2.6, 0.4 + i * 0.3),
            3.4,
            i % 2 ? 'aural' : 'rosa',
          );
        }
      X.big(0.98, 'psi', { R: 170, star: 88, ring: 160, flash: 0.7, shake: 11 });
      s.wobble = 3 * K.env(0.98, 1.7);
      X.down(2, 'rosa', 1.55, 2.15, 'A');
    },
  ),
  'psycho-shift': ofPieces(1.8, 1742, [[0.1, 'typePsychic']], () => {
    K.dk(0.5);
    K.tint('A', 'veneno', 0.6, 0.02, 0.8);
    K.drain('veneno', {
      from: 'A',
      to: 'D',
      k: 'calavera',
      n: 5,
      t0: 0.3,
      t1: 0.7,
      r: 12,
      arc: 50,
    });
    K.rings('psi', { t0: 0.2, n: 2, R0: 90, R1: 20 });
    K.tint('D', 'veneno', 0.6, 0.85, 1.72);
    K.rise('burbuja', 'veneno', { w: 'D', t0: 0.9, n: 6 });
  }),
  'psyshield-bash': ofPieces(
    1.8,
    5092,
    [
      [0.1, 'barrier'],
      [0.7, 'heavyBlow'],
      [1.1, 'statRise'],
    ],
    () => {
      K.dk(0.45);
      X.R(0.68, { in: 0.34, arc: 6 });
      const [x, q] = K.pos('A');
      K.wall('psi', 0.1, 1, { w: [x, q], k: 'hexa', rows: 1, r: 18, d: 46 });
      K.hit(0.7, 'psi', { R: 110, star: 62, n: 12, ring: 90, shake: 8 });
      X.up(1, 'metal', 1.1, 1.75);
    },
  ),
  psywave: ofPieces(1.8, 491, [[0.1, 'typePsychic']], (t, s, A, D) => {
    K.dk(0.45);
    for (let i = 0; i < 6; i++) {
      const u = span(t, 0.15 + i * 0.11, 0.8 + i * 0.11);
      if (u > 0 && u < 1) {
        const x = mix(A.mx, D.x, u),
          q = mix(A.my, D.y, u);
        K.ln(
          Array.from({ length: 15 }, (_, k) => [
            x + Math.sin(k * 0.9 + t * 18) * 9,
            q - 42 + k * 6,
          ]),
          3.4 * Math.sin(Math.PI * u) + 1,
          i % 2 ? 'psi' : 'rosa',
        );
      }
    }
    s.wobble = 2 * K.env(0.4, 1.5);
    K.blink(0.8, 1.5, 4);
  }),
  'skill-swap': ofPieces(1.8, 995, [[0.1, 'typePsychic']], (t) => {
    K.dk(0.4);
    for (const [w, c1, k] of [
      ['A', 'aural', 0],
      ['D', 'rosa', 1],
    ] as const) {
      const u = soft(span(t, 0.35, 1.05)),
        P = K.pos(w),
        Q = K.pos(k ? 'A' : 'D');
      const x = mix(P[0], Q[0], u),
        q = mix(P[1], Q[1], u) + Math.sin(u * Math.PI) * (k ? 56 : -56);
      for (let i = 0; i < 6; i++)
        K.gl(
          'brillo',
          x + Math.cos(i * 1.05 + t * 7) * 17,
          q + Math.sin(i * 1.05 + t * 7) * 17,
          10 * K.env(0.08, 1.4),
          0,
          c1,
        );
      K.gl('espiral', x, q, 14 * K.env(0.08, 1.4), t * 6, c1);
    }
    K.rings('psi', { t0: 1.05, n: 2 });
    K.rings('psi', { w: 'D', t0: 1.05, n: 2 });
  }),
  'speed-swap': ofPieces(1.6, 3598, [[0.1, 'typePsychic']], (t) => {
    K.dk(0.3);
    for (const [P, Q, p1, k] of [
      [K.pos('A'), K.pos('D'), 'aural', -1],
      [K.pos('D'), K.pos('A'), 'oro', 1],
    ] as const)
      for (let i = 0; i < 4; i++) {
        const u = soft(span(t, 0.2 + i * 0.06, 0.75 + i * 0.06));
        if (u > 0 && u < 1)
          K.gl(
            'pie',
            mix(P[0], Q[0], u),
            mix(P[1], Q[1], u) + k * Math.sin(u * Math.PI) * 44,
            14 - i * 2,
            0,
            p1,
            1 - i * 0.2,
            0,
            Math.sign(Q[0] - P[0]),
          );
      }
    K.ghosts(0.9, 1.4, 3, 14, 'oro');
    K.rings('aural', { t0: 0.95, n: 1 });
    K.rings('oro', { w: 'D', t0: 0.95, n: 1 });
  }),
  synchronoise: ofPieces(
    1.9,
    3112,
    [
      [0.1, 'typePsychic'],
      [0.9, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.5);
      for (const w of ['A', 'D'] as const) {
        K.rings('psi', { w, t0: 0.15, n: 5, gap: 0.16, R1: 100, len: 0.6 });
        K.tint(w, 'psi', 0.35, 0.1, 1);
      }
      for (let k = 0; k < 2; k++)
        K.ln(
          Array.from({ length: 30 }, (_, i) => [
            mix(A.x, D.x, i / 29),
            mix(A.y, D.y, i / 29) + Math.sin(i * 0.9 - t * 20 + k * Math.PI) * 20,
          ]),
          3.4 * K.env(0.2, 1.2),
          k ? 'rosa' : 'aural',
        );
      K.hit(0.9, 'psi', { R: 115, n: 16, star: 54, ring: 0 });
      K.quake(0.6, 1.3, 4);
    },
  ),
  'take-heart': ofPieces(
    1.8,
    5516,
    [
      [0.1, 'typePsychic'],
      [1, 'statRiseHigh'],
    ],
    (_t, _s, A) => {
      K.dk(0.35);
      K.icon('corazon', 'aural', 0.1, 1.1, { w: 'A', r: 28, dy: -30, mode: 'beat' });
      K.rings('hada', { t0: 0.5, n: 3 });
      K.sparks(0.5, A.x, A.y - 30, { n: 22, R: 90, c: 'aural' });
      K.aura('aural', { t0: 0.6, t1: 1.7 });
      X.up(2, 'psi', 1, 1.72);
    },
  ),
  telekinesis: ofPieces(1.9, 2807, [[0.1, 'typePsychic']], (t, s, _A, D) => {
    K.dk(0.45);
    K.lz('A', 'psi', 100, K.env(0.1, 1.6));
    s.d.y -= 44 * K.env(0.3, 1.75, 0.5, 0.35);
    s.d.rot = Math.sin(t * 5) * 0.14 * K.env(0.3, 1.7);
    for (let i = 0; i < 4; i++)
      K.ln(
        X.arc(D.x, D.foot - 6 - i * 9, 44 - i * 7, 0, TAU, 0.26),
        3 * K.env(0.3 + i * 0.05, 1.6),
        i % 2 ? 'rosa' : 'psi',
        1,
        i > 1,
      );
    K.rings('psi', { w: 'D', t0: 0.3, n: 4, gap: 0.25, R0: 80, R1: 40 });
  }),
  trick: ofPieces(1.7, 566, [[0.1, 'typePsychic']], (t, _s, A, D) => {
    K.dk(0.25);
    const u = soft(span(t, 0.3, 0.95)),
      w = K.env(0.05, 1.45);
    K.gl(
      'bayas',
      mix(A.x, D.x, u),
      mix(A.y - 20, D.y, u) - Math.sin(u * Math.PI) * 70,
      16 * w,
      u * 9,
      'rojo',
    );
    K.gl(
      'gema',
      mix(D.x, A.x, u),
      mix(D.y, A.y - 20, u) + Math.sin(u * Math.PI) * 50,
      16 * w,
      -u * 9,
      'aural',
    );
    K.icon('duda', 'psi', 1, 1.62, { r: 15, dy: -58 });
    K.rings('psi', { w: 'C', t0: 0.5, n: 2 });
  }),
  'trick-room': ofPieces(2.2, 2228, [[0.1, 'typePsychic']], (t, s) => {
    K.dk(0.6);
    const q = K.env(0.1, 2.05, 0.5, 0.3),
      u = out(span(t, 0.1, 0.7));
    for (let i = 0; i < 7; i++) {
      const w = i / 6;
      K.ln(
        [
          [(mix(256, 512 * w, u) * s.w) / 512, (mix(120, 130, u) * s.h) / 238],
          [(mix(256, 900 * w - 194, u) * s.w) / 512, (mix(120, 240, u) * s.h) / 238],
        ],
        2.4,
        'psi',
        q,
        1,
      );
    }
    for (let i = 0; i < 5; i++)
      K.ln(
        [
          [((256 - 256 * u) * s.w) / 512, ((132 + i * i * 6) * s.h) / 238],
          [((256 + 256 * u) * s.w) / 512, ((132 + i * i * 6) * s.h) / 238],
        ],
        2.4,
        'psi',
        q,
        1,
      );
    for (const k of [-1, 1])
      K.ln(
        [
          [((256 + k * 250 * u) * s.w) / 512, 6],
          [((256 + k * 250 * u) * s.w) / 512, s.h - 4],
        ],
        4,
        'rosa',
        q,
      );
    K.ln(
      [
        [((256 - 250 * u) * s.w) / 512, 6],
        [((256 + 250 * u) * s.w) / 512, 6],
      ],
      4,
      'rosa',
      q,
    );
    K.icon('reloj', 'psi', 0.7, 1.9, { w: [s.w / 2, (60 * s.h) / 238], r: 24, spin: -4 });
    K.wash('psi', 0.14, 0.3, 2);
  }),
  'twin-beam': ofPieces(
    1.6,
    5896,
    [
      [0.1, 'typePsychic'],
      [0.4, 'impact'],
      [0.68, 'impact'],
    ],
    (_t, _s, A, D, z) => {
      K.dk(0.55);
      for (const k of [-1, 1]) {
        K.gl('ojo', A.x + k * 16, A.y - 70, 13 * K.env(0.05, 1.1), 0, 'psi');
        const T = k < 0 ? 0.34 : 0.62,
          f = K.env(T, T + 0.36, 0.04, 0.18);
        if (f > 0)
          K.ln(
            [
              [A.x + k * 16, A.y - 70],
              [D.x + z * 60, D.y + k * 12],
            ],
            8 * f,
            k < 0 ? 'psi' : 'aural',
          );
        K.hit(T + 0.06, k < 0 ? 'psi' : 'aural', {
          w: [D.x, D.y + k * 12],
          star: 44,
          n: 8,
          ring: 60,
        });
      }
    },
  ),
  'prismatic-laser:2': resting('psi', [[0.1, 'moveFailed']]),
} satisfies Record<string, OwnMove>;
