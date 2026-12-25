import type { Draw, Fighter, Frame, OwnMove } from '../frame';
import { inn, mix, out, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { SCENERIES } from '../scenery';
import { X } from '../shortcuts';
import { charging, holding, secondTurn } from './turns-more';

/** The lines of the ground that feed Geomancy; [u] how much there is of each */
const lines = (u: (i: number) => number, s: Frame, A: Fighter): void => {
  for (let i = 0; i < 9; i++) {
    const x = ((30 + i * 57) * s.w) / 512;
    K.ln(
      [
        [x, s.h + 2],
        [mix(x, A.x, 0.4), (200 * s.h) / 238],
        [A.x, A.foot - 10],
      ],
      u(i),
      (['cura', 'aural', 'oro', 'hada'] as const)[i % 4],
      0.8,
      1,
    );
  }
};
/** What the ground gives while it gathers */
const fed: Draw = (t, s, A) => {
  const u = span(t, 0.2, 1);
  lines((i) => 3.4 * u * (0.7 + 0.3 * Math.sin(t * Math.PI + i)), s, A);
};

const geomancy = ofPieces(
  2.4,
  1207,
  [
    [0.1, 'typeFairy'],
    [1.4, 'statRiseHigh'],
  ],
  (_t, s, A) => {
    K.dk(0.7);
    for (let i = 0; i < 9; i++) {
      const x = ((30 + i * 57) * s.w) / 512;
      K.ln(
        [
          [x, s.h + 2],
          [mix(x, A.x, 0.4), (200 * s.h) / 238],
          [A.x, A.foot - 10],
        ],
        4 * K.env(0.1 + i * 0.03, 1.4, 0.3, 0.3),
        (['cura', 'aural', 'oro', 'hada'] as const)[i % 4],
        0.8,
        1,
      );
    }
    K.gather('oro', 0.2, 1.2, { R: 160, n: 34, r: 4 });
    K.aura('hada', { t0: 0.6, t1: 2.2, size: 17, n: 40, h: 1.6 });
    K.hit(1.25, 'oro', { w: 'A', n: 0, star: 60, ring: 150, push: 0, flash: 0.5 });
    X.up(5, 'oro', 1.4, 2.32);
  },
);

export default {
  'alluring-voice': ofPieces(
    1.9,
    3037,
    [
      [0.1, 'typeFairy'],
      [0.85, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.4);
      for (let k = 0; k < 3; k++)
        K.ln(
          Array.from({ length: 26 }, (_, i) => {
            const w = (i / 25) * span(t, 0.1, 0.6);
            return [
              mix(A.mx, D.x, w),
              mix(A.my, D.y, w) + Math.sin(w * 10 - t * 7 + k * 0.5) * 20 + (k - 1) * 9,
            ];
          }),
          3 * K.env(0.1, 1.5),
          (['hada', 'aural', 'rosa'] as const)[k],
        );
      K.shots('nota', 'hada', { n: 7, t0: 0.2, gap: 0.13, fl: 0.55, r: 12, face: 0, spr: 60 });
      K.hit(0.85, 'hada', { star: 44, n: 10, ring: 90 });
      K.orbit('corazon', 'hada', {
        w: 'D',
        n: 4,
        R: 44,
        r: 8,
        dy: -52,
        sq: 0.3,
        t0: 0.95,
        t1: 1.82,
      });
    },
  ),
  'aromatic-mist': ofPieces(
    1.7,
    1225,
    [
      [0.05, 'typeFairy'],
      [0.8, 'statRise'],
    ],
    () => {
      K.dk(0.1);
      K.clouds('hada', { w: 'A', t0: 0.05, t1: 1.6, n: 13, W: 170, H: 90, r: 15 });
      K.rise('flor', 'rosa', { t0: 0.2, n: 7, r: 8 });
      X.up(1, 'aural', 0.8, 1.6);
    },
  ),
  'crafty-shield': ofPieces(
    1.7,
    540,
    [
      [0.1, 'typeFairy'],
      [0.2, 'barrier'],
    ],
    (_t, _s, _A, _D, z) => {
      K.dk(0.35);
      for (let i = 0; i < 3; i++)
        K.icon(
          (['corazon', 'estrella', 'gema'] as const)[i],
          (['hada', 'oro', 'aural'] as const)[i],
          0.1 + i * 0.08,
          1.5,
          { w: 'A', r: 24, dx: z * (34 + Math.abs(i - 1) * -8), dy: (i - 1) * 46 },
        );
      K.wall('hada', 0.2, 1.55, { rows: 1, d: 66, r: 17 });
      K.rings('hada', { t0: 0.5, n: 2 });
    },
  ),
  decorate: ofPieces(
    1.8,
    2029,
    [
      [0.1, 'typeFairy'],
      [1, 'statRiseHigh'],
    ],
    (t, _s, A, D) => {
      K.dk(0.1);
      (['flor', 'corazon', 'estrella', 'bayas', 'gema'] as const).forEach((k, i) => {
        const u = out(span(t, 0.1 + i * 0.1, 0.4 + i * 0.1)),
          q = Math.PI + ((i + 0.5) / 5) * Math.PI;
        K.gl(
          k,
          mix(A.x, D.x + Math.cos(q) * 52, u),
          mix(A.y, D.y + 6 + Math.sin(q) * 62, u),
          14 * u * (1 - span(t, 1.5, 1.72)),
          Math.sin(t * 5 + i) * 0.2,
          (['hada', 'rosa', 'oro', 'rojo', 'aural'] as const)[i],
        );
      });
      X.up(2, 'rosa', 1, 1.72, 'D');
    },
  ),
  'draining-kiss': ofPieces(
    1.8,
    403,
    [
      [0.1, 'typeFairy'],
      [0.7, 'punch'],
      [1.15, 'healing'],
    ],
    () => {
      K.dk(0.3);
      X.R(0.6, { gap: 44, stay: 0.5 });
      K.strike('labios', 'rosa', 0.5, 0.7, { r: 26, dist: 60, hold: 0.24 });
      K.hit(0.7, 'hada', { star: 40, n: 0, ring: 70, sp: 12 });
      K.drain('hada', { k: 'corazon', n: 7, t0: 0.85, t1: 1.15, r: 10, arc: 40 });
      K.heal(1.15, 1.75);
    },
  ),
  'fairy-lock': ofPieces(1.8, 995, [[0.1, 'typeFairy']], (t) => {
    K.dk(0.45);
    for (const w of ['A', 'D'] as const) {
      K.icon('candado', 'hada', 0.4, 1.62, { w, r: 24, dy: -4 });
      const [x, q] = K.pos(w),
        k = out(span(t, 0.1, 0.5)),
        f = 1 - span(t, 1.4, 1.62);
      for (let i = 0; i < 8; i++) {
        const Q = (i / 8) * TAU + t;
        K.gl(
          'eslabon',
          x + Math.cos(Q) * mix(120, 54, k),
          q + 20 + Math.sin(Q) * mix(50, 18, k),
          11 * k * f,
          Q + 1.57,
          i % 2 ? 'oro' : 'hada',
          1,
          Math.sin(Q) < 0,
        );
      }
    }
  }),
  'fairy-wind': ofPieces(
    1.5,
    858,
    [
      [0.1, 'typeFairy'],
      [0.7, 'impact'],
    ],
    (_t, s) => {
      K.dk(0.25);
      K.winds('hada', {
        n: 6,
        t0: 0.1,
        t1: 1.2,
        w: 4,
        amp: 12,
        y0: (60 * s.h) / 238,
        y1: (200 * s.h) / 238,
      });
      K.shots('brillo', 'hada', {
        n: 10,
        t0: 0.12,
        gap: 0.05,
        fl: 0.5,
        r: 9,
        spr: 90,
        spin: 4,
        pop: 0.5,
      });
      K.hit(0.7, 'hada', { star: 34, n: 0, ring: 60, sp: 14 });
    },
  ),
  'fleur-cannon': ofPieces(
    2.3,
    1742,
    [
      [0, 'charge'],
      [0.68, 'typeFairy'],
      [0.85, 'explosion'],
      [1.7, 'statFallLow'],
    ],
    (t, _s, A) => {
      K.dk(0.7);
      const u = out(span(t, 0.1, 0.55)),
        w = 1 - span(t, 1.6, 1.85);
      for (let i = 0; i < 8; i++) {
        const q = (i / 8) * TAU;
        K.gl(
          'petalo',
          A.mx + Math.cos(q) * 34 * u,
          A.my + Math.sin(q) * 34 * u,
          24 * u * w,
          q + 1.57,
          i % 2 ? 'hada' : 'metal',
        );
      }
      K.gather('hada', 0.1, 0.65, { w: 'M', R: 110 });
      K.beam('hada', 0.68, 1.6, { w: 22, over: 110, amp: 3 });
      K.shots('petalo', 'rosa', {
        n: 14,
        t0: 0.7,
        gap: 0.05,
        fl: 0.28,
        r: 10,
        spin: 9,
        spr: 70,
        pop: 0,
      });
      X.big(0.85, 'hada', { star: 60 });
      X.down(2, 'rosa', 1.7, 2.25, 'A');
    },
  ),
  'floral-healing': ofPieces(
    1.9,
    1667,
    [
      [0.1, 'typeFairy'],
      [0.6, 'healing'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.15);
      for (let i = 0; i < 8; i++) {
        const q = (i / 8) * TAU,
          u = out(span(t, 0.1 + i * 0.04, 0.5 + i * 0.04));
        K.gl(
          'flor',
          D.x + Math.cos(q) * 62,
          D.foot - 4 + Math.sin(q) * 18,
          14 * u * (1 - span(t, 1.6, 1.85)),
          t * 2,
          i % 2 ? 'hada' : 'oro',
          1,
          Math.sin(q) < 0,
        );
      }
      K.rise('petalo', 'hada', { w: 'D', t0: 0.3, n: 9, r: 8 });
      K.heal(0.6, 1.85, 'D');
    },
  ),
  'flower-shield': ofPieces(
    1.8,
    677,
    [
      [0.1, 'typeFairy'],
      [0.9, 'statRise'],
    ],
    (t, _s, A) => {
      K.dk(0.25);
      for (let i = 0; i < 6; i++) {
        const q = (i / 6) * TAU + t * 1.4,
          u = out(span(t, 0.1, 0.5));
        K.gl(
          'petalo',
          A.x + Math.cos(q) * 46 * u,
          A.y + Math.sin(q) * 46 * u,
          36 * u * (1 - span(t, 1.45, 1.65)),
          q + 1.57,
          i % 2 ? 'hada' : 'rosa',
          0.9,
          Math.sin(q) < 0,
        );
      }
      K.rings('hada', { t0: 0.4, n: 2 });
      X.up(1, 'metal', 0.9, 1.7);
    },
  ),
  geomancy,
  'light-of-ruin': ofPieces(
    2.3,
    1499,
    [
      [0, 'charge'],
      [0.65, 'typeFairy'],
      [0.82, 'explosion'],
    ],
    (t, _s, A) => {
      K.dk(0.85);
      const q = K.env(0.05, 0.85, 0.3, 0.1);
      for (let i = 0; i < 5; i++)
        K.gl(
          'petalo',
          A.mx + Math.cos(i * 1.257 + t * 3) * 24,
          A.my + Math.sin(i * 1.257 + t * 3) * 24,
          24 * q,
          i * 1.257 + t * 3 + 1.57,
          i % 2 ? 'rosa' : 'rojo',
        );
      K.beam('rosa', 0.65, 1.55, { w: 28, over: 130, amp: 4 });
      K.beam('luz', 0.7, 1.5, { w: 12, over: 130, amp: 2 });
      K.quake(0.65, 1.55, 7);
      X.big(0.82, 'rosa', { R: 180, star: 60, ring: 170, flash: 0.8 });
      X.recoil(1.7, 'r');
    },
  ),
  'magical-torque': ofPieces(
    1.8,
    2900,
    [
      [0.1, 'typeFairy'],
      [0.7, 'heavyBlow'],
    ],
    (t, _s, _A, _D, z) => {
      K.dk(0.4);
      K.sway(0.05, 0.35, 3, 60);
      X.R(0.68, { in: 0.26, arc: 0 });
      if (t < 1.1)
        for (const q of [-1, 1]) {
          const x = K.pos('A')[0] + q * 30,
            w = K.foot('A')[1] - 8;
          K.gl('cadena', x, w, 15 * K.env(0.05, 1.1), t * 26 * z, 'hada');
          for (let i = 0; i < 5; i++)
            K.gl(
              'brillo',
              x - z * (14 + i * 12),
              w - i * 6,
              (9 - i) * K.env(0.1, 1.1),
              t * 5 + i,
              (['rosa', 'oro', 'aural'] as const)[i % 3],
            );
        }
      K.hit(0.7, 'hada', { R: 120, star: 64, n: 16, ring: 90, shake: 9 });
    },
  ),
  'misty-explosion': ofPieces(
    2.2,
    2657,
    [
      [0.1, 'typeFairy'],
      [0.92, 'explosion'],
      [1.12, 'impact'],
    ],
    (t, _s, A) => {
      K.dk(0.5);
      K.size('A', 1.2, 0.1, 1);
      for (let i = 0; i < 4; i++)
        K.tint('A', i % 2 ? 'luz' : 'hada', 0.8, 0.15 + i * 0.18, 0.33 + i * 0.18, 3);
      K.clouds('hada', { w: 'A', t0: 0.1, t1: 1, n: 9, W: 120, r: 14 });
      K.hit(0.92, 'hada', {
        w: 'A',
        n: 30,
        R: 200,
        star: 110,
        ring: 200,
        flash: 0.8,
        push: 0,
        shake: 13,
      });
      for (let i = 0; i < 14; i++) {
        const q = (i / 14) * TAU,
          u = out(span(t, 0.94, 1.7));
        if (t > 0.94)
          K.pf(
            A.x + Math.cos(q) * 260 * u,
            A.y + Math.sin(q) * 130 * u,
            26,
            1 - span(t, 1.5, 2.1),
            i % 2 ? 'hada' : 'luz',
          );
      }
      K.hit(1.12, 'hada', { R: 120, n: 16, star: 60, ring: 110 });
    },
  ),
  'misty-terrain': ofPieces(2.1, 814, [[0.1, 'typeFairy']], (_t, _s, A) => {
    K.dk(0.25);
    K.sky(SCENERIES.misty, K.env(0.15, 2, 0.5, 0.4));
    K.rings('hada', { w: [A.x, A.foot], t0: 0.1, n: 3, sq: 0.28, R1: 260, len: 0.8 });
  }),
  'natures-madness': ofPieces(
    2.1,
    1972,
    [
      [0.1, 'typeFairy'],
      [1, 'explosion'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.75);
      K.wash('cura', 0.16, 0.1, 1.9);
      K.winds('cura', { n: 7, t0: 0.1, t1: 1.5, w: 4 });
      for (let i = 0; i < 4; i++) {
        const q = (i / 4) * TAU + t * 3,
          u = inn(span(t, 0.4, 0.98));
        if (u < 1)
          K.gl(
            (['hoja', 'gota', 'chispa', 'corazon'] as const)[i],
            D.x + Math.cos(q) * mix(150, 0, u),
            D.y + Math.sin(q) * mix(100, 0, u),
            24,
            q,
            (['planta', 'agua', 'elec', 'hada'] as const)[i],
          );
      }
      K.hit(1, 'cura', { R: 130, star: 72, n: 20, ring: 130, flash: 0.4, shake: 9 });
      K.tint('D', 'oscuro', 0.6, 1, 2);
    },
  ),
  'sparkly-swirl': ofPieces(
    2,
    2047,
    [
      [0.1, 'typeFairy'],
      [0.95, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.45);
      for (let k = 0; k < 2; k++)
        for (let i = 0; i < 18; i++) {
          const w = i / 17,
            u = span(t, 0.1, 0.6),
            f = K.env(0.1, 1.7),
            Q = w * 11 - t * 8 + k * Math.PI;
          if (w < u)
            K.gl(
              i % 3 ? 'brillo' : 'corazon',
              mix(A.mx, D.x, w),
              mix(A.my, D.y, w) + Math.sin(Q) * 34 * w,
              9 * f,
              0,
              k ? 'rosa' : 'aural',
              1,
              Math.cos(Q) < 0,
            );
        }
      K.tornado('hada', { t0: 0.6, t1: 1.8, R0: 30, R1: 64, n: 44 });
      K.hit(0.95, 'hada', { star: 50, n: 14, ring: 100 });
      K.rings('cura', { t0: 1.2, n: 2 });
    },
  ),
  'spirit-break': ofPieces(
    1.7,
    2290,
    [
      [0.05, 'typeFairy'],
      [0.66, 'punch'],
      [1, 'statFall'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.45);
      K.aura('hada', { t0: 0.05, t1: 0.9, size: 14 });
      X.R(0.64, { in: 0.28 });
      K.strike('puno', 'hada', 0.46, 0.66, { r: 36, dist: 120 });
      K.hit(0.66, 'hada', { star: 64, n: 16, ring: 90, shake: 8 });
      for (const k of [-1, 1]) {
        const u = out(span(t, 0.7, 1.15));
        if (t > 0.7 && t < 1.3)
          K.gl(
            'corazon',
            D.x + k * 40 * u,
            D.y - 30 + 30 * u * u,
            15 * (1 - span(t, 1.05, 1.3)),
            k * u,
            'hada',
          );
      }
      X.down(1, 'rosa', 1, 1.62);
    },
  ),
  'springtide-storm': ofPieces(
    2.3,
    2825,
    [
      [0.1, 'typeFairy'],
      [0.8, 'impact'],
      [1.35, 'impact'],
    ],
    () => {
      K.dk(0.5);
      K.tornado('hada', { t0: 0.15, t1: 2.1, R0: 28, R1: 90, h: 1.6, turns: 4 });
      K.tornado('rosa', { t0: 0.3, t1: 2, R0: 18, R1: 60, h: 1.4, n: 34, k: 'petalo', r: 10 });
      K.rain('corazon', 'hada', { t0: 0.5, t1: 1.5, n: 10, r: 9, spin: 2 });
      K.hit(0.8, 'hada', { star: 0, n: 8, ring: 110 });
      K.hit(1.35, 'rosa', { star: 50, n: 12, ring: 120 });
    },
  ),
  'strange-steam': ofPieces(
    1.9,
    2458,
    [
      [0.1, 'typeFairy'],
      [0.75, 'impact'],
    ],
    () => {
      K.dk(0.4);
      K.clouds('hada', { from: 'M', t0: 0.1, t1: 1.8, n: 13, W: 150, H: 90, r: 17 });
      K.clouds('psi', { from: 'M', t0: 0.2, t1: 1.7, n: 7, W: 130, H: 80, r: 13 });
      K.hit(0.75, 'hada', { star: 36, n: 6, ring: 80 });
      K.orbit('estrella', 'oro', { w: 'D', n: 3, R: 40, r: 8, dy: -58, sq: 0.3, t0: 1, t1: 1.82 });
    },
  ),
  'geomancy:1': charging(
    1.6,
    'oro',
    [
      [0.03, 'typeFairy'],
      [0.15, 'charge'],
    ],
    fed,
  ),
  'geomancy:wait': holding('oro', fed),
  'geomancy:2': secondTurn(geomancy, 1.1, [[0.05, 'typeFairy']]),
} satisfies Record<string, OwnMove>;
