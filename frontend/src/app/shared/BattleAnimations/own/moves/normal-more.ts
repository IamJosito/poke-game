import type { Draw, OwnMove } from '../frame';
import { go } from '../kit';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';
import { charging, holding, secondTurn } from './turns-more';

/** The wind around whoever makes a Razor Wind */
const blades: Draw = (t, _s, A) => {
  for (let i = 0; i < 3; i++) {
    const q = t * TAU * (i + 1) + i;
    K.ln(
      X.arc(A.x, A.y, 60 + i * 9, q, q + 2.6, 0.4),
      4 * span(t, 0.2, 0.7),
      i % 2 ? 'aural' : 'viento',
    );
  }
};
/** The head lowered before a Skull Bash */
const crouched: Draw = (t, s, _A, _D, z) => {
  const u = span(t, 0.1, 0.6);
  s.a.s *= 1 - 0.12 * u;
  s.a.rot = z * 0.28 * u;
  s.a.y += 7 * u;
};

const razorWind = ofPieces(
  2.2,
  584,
  [
    [0.05, 'typeNormal'],
    [1, 'cut'],
    [1.12, 'cut'],
    [1.36, 'cut'],
  ],
  (t, _s, A, D, z) => {
    K.dk(0.4);
    K.winds('viento', { n: 6, t0: 0.05, t1: 0.9, w: 3, y0: A.y - 60, y1: A.foot });
    K.orbit(null, 'viento', { n: 18, R: 64, r: 5, spd: 11, t0: 0.05, t1: 0.9, close: 1 });
    [1, 1.12, 1.24, 1.36].forEach((T, i) => {
      const u = span(t, T - 0.24, T);
      if (u > 0 && u < 1)
        K.ln(
          X.arc(
            mix(A.mx, D.x, u),
            mix(A.my, D.y + (i - 1.5) * 18, u),
            26,
            z > 0 ? -1.2 : Math.PI - 1.2,
            z > 0 ? 1.2 : Math.PI + 1.2,
          ),
          8,
          'viento',
        );
      K.cuts('viento', { t0: T - 0.04, q: i % 2 ? 2.2 : 0.9, L: 60, w: 12 });
      K.hit(T, 'viento', { n: 0, star: 30, ring: 44, sp: 10, push: 6 });
    });
  },
);

const bide = ofPieces(
  1.9,
  809,
  [
    [0.03, 'charge'],
    [0.88, 'typeNormal'],
    [0.92, 'impact'],
    [1, 'explosion'],
  ],
  () => {
    K.dk(0.5);
    K.size('A', 1.1, 0.1, 1);
    for (let i = 0; i < 3; i++) {
      K.blinkA(0.1 + i * 0.22, 0.22 + i * 0.22);
      K.rings('rojo', { t0: 0.12 + i * 0.22, n: 1, R0: 90, R1: 20 });
    }
    K.tint('A', 'rojo', 0.7, 0.3, 1);
    K.hit(0.92, 'luz', { w: 'A', n: 0, star: 70, ring: 90, push: 0 });
    K.beam('luz', 0.88, 1.4, { w: 18, over: 80 });
    K.hit(1, 'luz', { R: 120, star: 72, n: 12, ring: 110, flash: 0.5, shake: 9 });
  },
);

const skullBash = ofPieces(
  2.2,
  1269,
  [
    [0.1, 'typeNormal'],
    [1.15, 'heavyBlow'],
  ],
  (_t, s, A, _D, z) => {
    K.dk(0.4);
    K.size('A', 0.86, 0.1, 0.85);
    s.a.y += 8 * K.env(0.1, 0.85);
    K.lean(0.1, 0.85, 0.3);
    K.gather('luz', 0.1, 0.75, { w: [A.x + z * 20, A.y - 40], R: 60 });
    X.R(1.13, { in: 0.26, back: 0, gap: 26, arc: 4 });
    K.ghosts(0.88, 1.16, 4, 24, 'luz');
    K.strike('cabeza', 'luz', 0.94, 1.15, { r: 34, dist: 110 });
    K.hit(1.15, 'luz', { star: 84, R: 120, n: 14, ring: 120, flash: 0.45, shake: 11, push: 20 });
  },
);

export default {
  barrage: ofPieces(
    1.8,
    1587,
    [
      [0.1, 'typeNormal'],
      [0.46, 'volley'],
      [0.63, 'volley'],
      [0.8, 'volley'],
      [0.97, 'volley'],
      [1.14, 'impact'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.25);
      for (let i = 0; i < 5; i++) {
        const T = 0.12 + i * 0.17;
        K.shots('bola', (['oro', 'rojo', 'aural', 'cura', 'rosa'] as const)[i], {
          n: 1,
          t0: T,
          fl: 0.34,
          r: 15,
          spr: 0,
          to: [D.x + (rnd(i) - 0.5) * 40, D.y + (rnd(i + 2) - 0.5) * 50],
          arc: 50 + i * 6,
          pop: 0,
        });
        K.hit(T + 0.34, (['oro', 'rojo', 'aural', 'cura', 'rosa'] as const)[i], {
          w: [D.x + (rnd(i) - 0.5) * 40, D.y + (rnd(i + 2) - 0.5) * 50],
          star: 30,
          n: 5,
          ring: 36,
          push: 5,
        });
      }
    },
  ),
  bide,
  'blood-moon': ofPieces(
    2.3,
    11270,
    [
      [0.1, 'typeNormal'],
      [0.86, 'explosion'],
    ],
    (_t, s, _A, D, z) => {
      K.dk(0.85);
      K.wash('rojo', 0.16, 0.1, 2.1);
      const w = K.env(0.05, 1.8, 0.4, 0.3);
      K.gl('bola', s.w / 2, (54 * s.h) / 238, 40 * w, 0, 'rojo', 1, 1);
      K.lz([s.w / 2, (54 * s.h) / 238], 'rojo', 190, w);
      const f = K.env(0.72, 1.55, 0.06, 0.25);
      if (f > 0) {
        K.ln(
          [
            [s.w / 2, (54 * s.h) / 238],
            [D.x + z * 60, D.y + 40],
          ],
          27 * f,
          'rojo',
        );
        K.ln(
          [
            [s.w / 2, (54 * s.h) / 238],
            [D.x + z * 60, D.y + 40],
          ],
          11 * f,
          'rosa',
        );
      }
      X.big(0.86, 'rojo', { R: 175, star: 86, ring: 165 });
      K.quake(0.72, 1.5, 6);
    },
  ),
  boomburst: ofPieces(
    2.1,
    7951,
    [
      [0.1, 'typeNormal'],
      [0.82, 'explosion'],
    ],
    (t, s, A) => {
      K.dk(0.55);
      K.size('A', 1.15, 0.05, 0.5);
      for (let i = 0; i < 6; i++) {
        const u = span(t, 0.4 + i * 0.1, 1.1 + i * 0.1);
        if (u > 0 && u < 1)
          K.ln(
            X.arc(A.x, A.y, 30 + 420 * u, 0, TAU, 0.65, 44),
            13 * (1 - u) + 1,
            i % 2 ? 'luz' : 'viento',
            1 - u * 0.5,
            i % 2,
          );
      }
      K.quake(0.4, 1.6, 10);
      s.wobble = 3 * K.env(0.5, 1.6);
      K.hit(0.82, 'luz', {
        R: 150,
        star: 90,
        n: 0,
        ring: 160,
        sp: 30,
        flash: 0.6,
        shake: 12,
        push: 24,
      });
    },
  ),
  'chip-away': ofPieces(
    1.7,
    6992,
    [
      [0.1, 'typeNormal'],
      [0.48, 'cut'],
      [0.7, 'cut'],
      [0.92, 'cut'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.3);
      X.R(0.4, { stay: 0.75 });
      for (let i = 0; i < 3; i++) {
        const T = 0.48 + i * 0.22;
        K.cuts('luz', { t0: T - 0.04, q: [0.8, 2.3, 1.5][i], L: 46, w: 11 });
        K.hit(T, 'arena', { star: 30 + i * 8, n: 0, ring: 40, sp: 8, push: 6 });
        K.shots('hexa', 'metal', {
          w: 'D',
          to: [D.x, D.foot],
          n: 3,
          t0: T,
          gap: 0.01,
          fl: 0.45,
          spr: 120,
          arc: 50,
          r: 7,
          spin: 8,
          pop: 0,
        });
      }
    },
  ),
  'comet-punch': ofPieces(
    1.7,
    478,
    [
      [0.1, 'typeNormal'],
      [0.42, 'volley'],
      [0.57, 'volley'],
      [0.72, 'volley'],
      [0.87, 'volley'],
      [1.02, 'punch'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.3);
      X.R(0.36, { stay: 0.85 });
      for (let i = 0; i < 5; i++) {
        const T = 0.42 + i * 0.15,
          y0 = [-24, 10, -8, 24, 0][i];
        for (let k = 0; k < 7; k++) {
          const u = span(t, T - 0.16, T) - k * 0.08;
          if (u > 0 && t < T + 0.03)
            K.F(D.x - z * 110 * (1 - u), D.y + y0 - 50 * (1 - u), 13 - k * 1.5, k / 7, 'oro');
        }
        K.strike('puno', 'oro', T - 0.12, T, { r: 18, dist: 60, dy: y0, hold: 0.03, tail: 0 });
        K.hit(T, 'oro', { w: [D.x, D.y + y0], n: 0, star: 32, ring: 36, sp: 8, push: 7 });
      }
    },
  ),
  constrict: ofPieces(
    1.6,
    1512,
    [
      [0.1, 'typeNormal'],
      [0.72, 'blow'],
      [0.9, 'statFall'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.25);
      X.R(0.4, { stay: 0.75 });
      const u = out(span(t, 0.4, 0.65)),
        w = 1 - span(t, 1.15, 1.35);
      for (let k = 0; k < 2; k++)
        K.ln(
          Array.from({ length: 24 }, (_, i) => {
            const f = (i / 23) * u;
            return [D.x + Math.cos(f * 13 + k * Math.PI) * 46, D.foot - 6 - f * 96];
          }),
          (t > 0.4 ? 6 : 0) * w,
          k ? 'rosa' : 'lodo',
        );
      K.size('D', 0.92, 0.65, 1.2);
      K.hit(0.72, 'luz', { star: 26, n: 0, ring: 40, sp: 6, shake: 3 });
      X.down(1, 'aural', 0.9, 1.5);
    },
  ),
  'crush-grip': ofPieces(
    1.9,
    6612,
    [
      [0.1, 'typeNormal'],
      [0.8, 'explosion'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.55);
      const u = out(span(t, 0.2, 0.55)),
        g1 = inn(span(t, 0.62, 0.8)),
        w = 1 - span(t, 1.4, 1.65);
      for (let i = 0; i < 4; i++) {
        K.ln(
          [
            [D.x + z * 70, D.y - 40 + i * 26],
            [D.x + z * mix(76, 46, g1), D.y - 46 + i * 28],
            [D.x - z * mix(30, 6, g1), D.y - 34 + i * 22],
          ],
          17 * w * u,
          'arena',
        );
      }
      K.ln(
        [
          [D.x - z * 70, D.y + 40],
          [D.x - z * mix(60, 20, g1), D.y + 4],
        ],
        19 * w * u,
        'arena',
      );
      s.d.s *= 1 - 0.26 * K.env(0.75, 1.35, 0.06, 0.25);
      K.hit(0.8, 'luz', { star: 66, n: 0, ring: 90, sp: 18, shake: 12, flash: 0.3 });
      K.quake(0.8, 1.35, 5);
    },
  ),
  'dizzy-punch': ofPieces(
    1.7,
    1848,
    [
      [0.1, 'typeNormal'],
      [0.55, 'punch'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.25);
      X.R(0.53);
      s.a.rot += Math.sin(t * 20) * 0.16 * K.env(0.05, 0.5);
      K.strike('puno', 'oro', 0.35, 0.55, { r: 27, q: z > 0 ? 2.6 : 0.5 });
      K.hit(0.55, 'oro', { star: 50, n: 6, ring: 60 });
      K.orbit('estrella', 'oro', {
        w: 'D',
        n: 5,
        R: 48,
        r: 9,
        dy: -56,
        sq: 0.3,
        spd: 8,
        t0: 0.6,
        t1: 1.62,
      });
      s.d.rot = Math.sin(t * 11) * 0.14 * K.env(0.65, 1.6);
    },
  ),
  'double-slap': ofPieces(
    1.7,
    341,
    [
      [0.1, 'typeNormal'],
      [0.42, 'volley'],
      [0.57, 'volley'],
      [0.72, 'volley'],
      [0.87, 'volley'],
      [1.02, 'punch'],
    ],
    (t, s, _A, D) => {
      K.dk(0.2);
      X.R(0.36, { stay: 0.85 });
      for (let i = 0; i < 5; i++) {
        const T = 0.42 + i * 0.15,
          k = i % 2 ? 1 : -1;
        K.strike('palma', 'luz', T - 0.1, T, {
          r: 22,
          q: k > 0 ? 0 : Math.PI,
          dist: 50,
          hold: 0.03,
          tail: 0,
        });
        K.hit(T, 'luz', {
          w: [D.x + k * 16, D.y - 10],
          n: 0,
          star: 28,
          ring: 30,
          sp: 6,
          push: 0,
          shake: 2,
        });
        if (t > T && t < T + 0.14) s.d.x -= k * 9;
      }
    },
  ),
  'egg-bomb': ofPieces(
    1.8,
    1070,
    [
      [0.1, 'typeNormal'],
      [0.76, 'explosion'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.3);
      K.ball('luz', 0.28, 0.75, { r: 25, k: 'huevo', arc: 90, tail: 0, spin: 7 });
      X.fh(0.76, 125, { shake: 9, flash: 0.3 });
      K.shots('huevo', 'luz', {
        w: 'D',
        to: [D.x, D.foot],
        n: 6,
        t0: 0.78,
        gap: 0.01,
        fl: 0.5,
        spr: 200,
        arc: 80,
        r: 8,
        spin: 9,
        pop: 0,
      });
      K.clouds('oscuro', { t0: 0.85, t1: 1.7, n: 7, r: 12 });
    },
  ),
  facade: ofPieces(
    1.6,
    4022,
    [
      [0.1, 'typeNormal'],
      [0.56, 'heavyBlow'],
    ],
    () => {
      K.dk(0.4);
      K.tint('A', 'veneno', 0.5, 0.02, 0.5);
      K.aura('rojo', { t0: 0.1, t1: 0.8, size: 12, n: 22 });
      X.R(0.54, { in: 0.24 });
      K.strike('puno', 'luz', 0.36, 0.56, { r: 30 });
      K.hit(0.56, 'lucha', { star: 66, n: 12, ring: 80, shake: 9 });
    },
  ),
  frustration: ofPieces(
    1.7,
    3629,
    [
      [0.1, 'typeNormal'],
      [0.58, 'heavyBlow'],
      [0.8, 'blow'],
    ],
    (_t, _s, A) => {
      K.dk(0.45);
      K.icon('corazon', 'oscuro', 0.05, 0.5, { w: 'A', r: 15, dy: -78 });
      K.ln(
        [
          [A.x - 10, A.y - 90],
          [A.x + 2, A.y - 78],
          [A.x - 6, A.y - 72],
          [A.x + 6, A.y - 62],
        ],
        3,
        'rojo',
        K.env(0.18, 0.5),
      );
      K.tint('A', 'oscuro', 0.5, 0.05, 1.1, 1);
      X.R(0.56);
      K.hit(0.58, 'oscuro', { star: 60, n: 12, ring: 70, shake: 9 });
      K.hit(0.8, 'rojo', { n: 0, star: 40, ring: 50, sp: 8 });
    },
  ),
  'head-charge': ofPieces(
    2,
    7465,
    [
      [0.1, 'typeNormal'],
      [0.85, 'heavyBlow'],
    ],
    (_t, _s, A, _D, z) => {
      K.dk(0.45);
      for (const T of [0.1, 0.28, 0.46]) {
        K.hop(T, T + 0.14, 5);
        K.clouds('arena', {
          w: [A.x - z * 30, A.foot - 4],
          t0: T,
          t1: T + 0.5,
          n: 3,
          H: 4,
          W: 40,
          r: 9,
        });
      }
      X.R(0.83, { in: 0.26, back: 18, gap: 20, arc: 0 });
      K.strike('cabeza', 'lodo', 0.66, 0.85, { r: 46, dist: 120 });
      K.hit(0.85, 'luz', { R: 125, star: 86, n: 10, ring: 120, flash: 0.45, shake: 12, push: 22 });
      X.recoil(1.5, 'luz');
    },
  ),
  'hidden-power': ofPieces(
    1.8,
    4071,
    [
      [0.1, 'typeNormal'],
      [0.85, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.5);
      for (let i = 0; i < 9; i++) {
        const q = (i / 9) * TAU + t * 3,
          u = inn(span(t, 0.48 + i * 0.02, 0.78 + i * 0.02)),
          R1 = 60 * out(span(t, 0.05, 0.35));
        if (u < 1)
          K.gl(
            'bola',
            mix(A.x + Math.cos(q) * R1, D.x, u),
            mix(A.y + Math.sin(q) * R1 * 0.8, D.y, u),
            11,
            0,
            (
              [
                'rojo',
                'agua',
                'elec',
                'planta',
                'hielo',
                'veneno',
                'psi',
                'dragon',
                'hada',
              ] as const
            )[i],
          );
      }
      K.hit(0.85, 'luz', { star: 58, n: 10, ring: 100, R: 100 });
    },
  ),
  'hold-back': ofPieces(
    1.5,
    8636,
    [
      [0.1, 'typeNormal'],
      [0.56, 'punch'],
    ],
    (_t, _s, _A, D, z) => {
      K.dk(0.2);
      X.R(0.54, { gap: 72 });
      K.strike('puno', 'luz', 0.38, 0.56, { r: 22, dist: 60, dx: -z * 16 });
      K.hit(0.56, 'luz', {
        w: [D.x - z * 20, D.y],
        star: 26,
        n: 0,
        ring: 34,
        sp: 6,
        push: 4,
        shake: 2,
      });
      K.icon('corazon', 'cura', 0.75, 1.4, { r: 13, dy: -58 });
    },
  ),
  'hyper-drill': ofPieces(
    1.8,
    11164,
    [
      [0.1, 'typeNormal'],
      [0.64, 'blow'],
      [0.8, 'blow'],
      [0.96, 'blow'],
      [1.1, 'blow'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.45);
      X.R(0.6, { stay: 0.6, in: 0.3 });
      const u = inn(span(t, 0.42, 0.62)),
        w = K.env(0.3, 1.2, 0.1, 0.15),
        x = D.x - z * mix(120, 40, u);
      K.gl('taladro', x, D.y, 48 * w, 0, 'metal', 1, 0, z);
      for (let i = 0; i < 4; i++)
        K.ln(
          [
            [x - z * 30 + z * i * 16, D.y - 24 + i * 5 + ((t * 60 + i * 7) % 12)],
            [x - z * 24 + z * i * 16, D.y + 20 - i * 4],
          ],
          3,
          'oro',
          w,
        );
      for (const T of [0.64, 0.8, 0.96, 1.1])
        K.hit(T, 'luz', { n: 0, star: 38, sp: 16, ring: 50, push: 5, shake: 6 });
      K.sway(0.62, 1.15, 4, 70, 'D');
    },
  ),
  'hyper-fang': ofPieces(
    1.6,
    2091,
    [
      [0.1, 'typeNormal'],
      [0.56, 'quake'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.35);
      X.R(0.52);
      for (const k of [-1, 1])
        K.gl(
          'colmillo',
          D.x + k * 13,
          D.y - 60 + 62 * inn(span(t, 0.36, 0.56)),
          30 * K.env(0.28, 0.95, 0.1, 0.15),
          0,
          'luz',
        );
      K.hit(0.56, 'luz', { star: 70, n: 8, ring: 90, flash: 0.25, shake: 9 });
      K.cracks('lodo', 0.58, 1.3);
    },
  ),
  judgment: ofPieces(
    2.4,
    6413,
    [
      [0.1, 'typeNormal'],
      [0.75, 'volley'],
      [0.91, 'volley'],
      [1.07, 'volley'],
      [1.23, 'volley'],
      [1.39, 'volley'],
      [1.45, 'explosion'],
    ],
    (t, _s, A, D) => {
      K.dk(0.8);
      for (let i = 0; i < 8; i++) {
        const q = (i / 8) * TAU + t * 2;
        K.gl(
          'gema',
          A.x + Math.cos(q) * 72,
          A.y - 20 + Math.sin(q) * 34,
          12 * K.env(0.05, 1),
          q,
          (['rojo', 'agua', 'elec', 'planta', 'psi', 'dragon', 'oro', 'hada'] as const)[i],
        );
      }
      const f0 = K.env(0.35, 0.8, 0.06, 0.2);
      K.ln(
        [
          [A.x, A.y],
          [A.x, -20],
        ],
        20 * f0,
        'oro',
      );
      for (let i = 0; i < 9; i++) {
        const T = 0.75 + i * 0.08,
          x = D.x + (rnd(i) - 0.5) * 170,
          f = K.env(T, T + 0.4, 0.04, 0.3);
        if (f > 0)
          K.ln(
            [
              [x, -20],
              [x, D.foot],
            ],
            15 * f,
            i % 2 ? 'luz' : 'oro',
          );
        K.hit(T, 'oro', {
          w: [x, D.foot - 6],
          n: 4,
          a: -1.57,
          open: 2,
          star: 26,
          ring: 40,
          sp: 10,
          push: 3,
        });
      }
      X.big(1.45, 'oro', { R: 170, star: 90, ring: 170, n: 20, flash: 0.8 });
    },
  ),
  'multi-attack': ofPieces(
    1.9,
    9277,
    [
      [0.1, 'typeNormal'],
      [0.5, 'cut'],
      [0.7, 'cut'],
      [0.86, 'cut'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.55);
      X.R(0.6, { stay: 0.55 });
      (['rojo', 'elec', 'cura', 'aural', 'psi'] as const).forEach((q, i) =>
        K.cuts(q, { t0: 0.5 + i * 0.07, q: [0.8, 2.3, 1.2, 1.9, 0.4][i], L: 92, w: 16, c: 20 }),
      );
      for (const T of [0.56, 0.7, 0.86])
        K.hit(T, 'luz', { star: 44 + (T - 0.5) * 80, n: 0, ring: 70, sp: 16, shake: 6 });
      for (let i = 0; i < 6; i++)
        K.gl(
          'gema',
          D.x + Math.cos(i) * 70 * span(t, 0.86, 1.4),
          D.y + Math.sin(i * 1.7) * 56 * span(t, 0.86, 1.4),
          10 * K.env(0.86, 1.45, 0.05, 0.3),
          i + t * 5,
          (['rojo', 'elec', 'cura', 'aural', 'psi', 'oro'] as const)[i],
        );
    },
  ),
  'natural-gift': ofPieces(
    1.8,
    5578,
    [
      [0.1, 'typeNormal'],
      [0.84, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.3);
      const w = K.env(0.05, 0.5);
      K.gl('bayas', A.x, A.y - 82, 18 * w * (1 + 0.3 * span(t, 0.3, 0.5)), 0, 'rojo');
      K.sparks(0.48, A.x, A.y - 82, { n: 14, R: 56, c: 'cura' });
      for (let i = 0; i < 9; i++) {
        const u = inn(span(t, 0.5 + i * 0.02, 0.82 + i * 0.02));
        if (u > 0 && u < 1)
          K.gl(
            i % 2 ? 'bayas' : 'hoja',
            mix(A.x, D.x, u),
            mix(A.y - 82, D.y, u) + Math.sin(i * 2) * 26 * Math.sin(u * Math.PI),
            13,
            u * 8,
            (['rojo', 'cura', 'aural'] as const)[i % 3],
          );
      }
      K.hit(0.84, 'cura', { star: 56, n: 14, ring: 90, R: 105, shake: 7 });
    },
  ),
  'population-bomb': ofPieces(
    2.1,
    10466,
    [
      [0.1, 'typeNormal'],
      [0.42, 'volley'],
      [0.54, 'volley'],
      [0.66, 'volley'],
      [0.9, 'volley'],
      [1.26, 'volley'],
      [1.38, 'impact'],
    ],
    (_t, s, A, D) => {
      K.dk(0.4);
      for (let i = 0; i < 10; i++) {
        const T = 0.3 + i * 0.12,
          q = i * 2.4,
          k = K.env(T - 0.14, T + 0.14, 0.07, 0.08);
        if (k > 0)
          s.ghost.push({
            x: D.x - A.x + Math.cos(q) * 64,
            y: D.foot - A.foot + Math.sin(q) * 30,
            s: 0.5,
            op: 0.9 * k,
            tint: ['#fff6dd', 0.2],
          });
        K.hit(T, i % 2 ? 'luz' : 'oro', {
          w: [D.x + Math.cos(q) * 24, D.y + Math.sin(q) * 24],
          n: 0,
          star: 26 + i * 2,
          ring: 30,
          sp: 6,
          push: 4,
          shake: 3 + i * 0.5,
        });
      }
    },
  ),
  present: ofPieces(
    1.8,
    3368,
    [
      [0.1, 'typeNormal'],
      [0.85, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.15);
      const u = span(t, 0.15, 0.55),
        x = mix(A.x, D.x, u),
        q = mix(A.y, D.y, u) - Math.sin(u * Math.PI) * 70,
        w = K.env(0.05, 0.86, 0.1, 0.03);
      K.ln(
        [
          [x - 15, q],
          [x + 15, q],
        ],
        30 * w,
        'rojo',
      );
      K.ln(
        [
          [x, q - 16],
          [x, q + 16],
        ],
        6 * w,
        'oro',
      );
      for (const k of [-1, 1]) K.gl('petalo', x + k * 8, q - 22, 9 * w, k * 0.9, 'oro');
      if (t > 0.6 && t < 0.85) K.quake(0.6, 0.86, 2);
      X.fh(0.85, 110, { star: 66 });
      for (let i = 0; i < 9; i++) {
        const Q = (i / 9) * TAU,
          k = out(span(t, 0.86, 1.4));
        if (t > 0.86 && t < 1.6)
          K.gl(
            'estrella',
            D.x + Math.cos(Q) * 90 * k,
            D.y + Math.sin(Q) * 70 * k,
            10 * (1 - span(t, 1.3, 1.6)),
            t * 5,
            (['oro', 'rosa', 'aural'] as const)[i % 3],
          );
      }
    },
  ),
  rage: ofPieces(
    1.6,
    672,
    [
      [0.05, 'typeNormal'],
      [0.56, 'heavyBlow'],
    ],
    (_t, _s, A) => {
      K.dk(0.4);
      K.tint('A', 'rojo', 0.55, 0.02, 1.3);
      K.icon('cruz', 'rojo', 0.05, 0.6, { w: 'A', r: 14, dx: 26, dy: -70, mode: 'beat' });
      K.clouds('luz', { w: [A.x, A.y - 60], t0: 0.05, t1: 0.6, n: 5, W: 90, H: 14, r: 8 });
      X.R(0.54);
      K.hit(0.56, 'rojo', { star: 54, n: 6, ring: 60, shake: 7 });
    },
  ),
  'razor-wind': razorWind,
  'relic-song': ofPieces(
    2.1,
    7708,
    [
      [0.1, 'typeNormal'],
      [1, 'impact'],
      [1.4, 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.45);
      for (let k = 0; k < 5; k++)
        K.ln(
          Array.from({ length: 28 }, (_, i) => {
            const w = (i / 27) * span(t, 0.1, 0.7);
            return [
              mix(A.mx, D.x + z * 40, w),
              mix(A.my, D.y, w) - 24 + k * 12 + Math.sin(w * 7 - t * 4) * 18,
            ];
          }),
          2,
          'cura',
          K.env(0.1, 1.8),
        );
      K.shots('nota', 'oro', { n: 9, t0: 0.2, gap: 0.14, fl: 0.7, r: 14, face: 0, spr: 60 });
      K.hit(1, 'cura', { star: 50, n: 8, ring: 110, R: 100 });
      K.hit(1.4, 'oro', { star: 44, n: 8, ring: 90 });
    },
  ),
  return: ofPieces(
    1.6,
    3200,
    [
      [0.1, 'typeNormal'],
      [0.56, 'heavyBlow'],
    ],
    () => {
      K.dk(0.15);
      for (const k of [-1, 1])
        K.icon('corazon', 'hada', 0.05, 0.6, { w: 'A', r: 11, dx: k * 24, dy: -76, mode: 'beat' });
      X.R(0.54);
      K.hit(0.56, 'oro', { star: 66, n: 0, ring: 90, sp: 16, shake: 7 });
      K.shots('corazon', 'hada', {
        w: 'D',
        to: 'D',
        n: 7,
        t0: 0.58,
        gap: 0.01,
        fl: 0.6,
        spr: 170,
        arc: 40,
        r: 10,
        face: 0,
        pop: 0,
      });
    },
  ),
  'revelation-dance': ofPieces(
    2,
    9127,
    [
      [0, 'charge'],
      [0.6, 'typeNormal'],
      [0.85, 'impact'],
    ],
    (t, s) => {
      K.dk(0.45);
      s.a.x += Math.sin(t * 7) * 26 * K.env(0.05, 1.1);
      s.a.rot = Math.sin(t * 7) * 0.2 * K.env(0.05, 1.1);
      K.orbit('pluma', 'rosa', { n: 6, R: 60, r: 13, spd: 7, t0: 0.05, t1: 1.1 });
      (['rosa', 'oro', 'psi'] as const).forEach((q, i) =>
        K.beam(q, 0.6 + i * 0.05, 1.4, { w: 9, amp: 22, wave: 4 + i, f: 14 }),
      );
      K.hit(0.85, 'rosa', { star: 58, n: 14, ring: 110, R: 115, flash: 0.3 });
    },
  ),
  'rock-climb': ofPieces(
    1.9,
    6201,
    [
      [0.1, 'typeNormal'],
      [0.85, 'explosion'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.35);
      K.quake(0.15, 0.8, 4);
      for (let i = 0; i < 5; i++)
        K.gl(
          'piedra',
          mix(A.x + z * 40, D.x, i / 4),
          mix(A.foot, D.foot, i / 4) + 6 - 26 * out(span(t, 0.1 + i * 0.1, 0.35 + i * 0.1)),
          26 * (1 - span(t, 1.4, 1.65)) * out(span(t, 0.1 + i * 0.1, 0.35 + i * 0.1)),
          i,
          'roca',
          1,
          1,
        );
      const u = span(t, 0.25, 0.83),
        k = soft(span(t, 1.2, 1.6));
      go(s, u * (1 - k), 0, 40);
      s.a.y -= Math.abs(Math.sin(u * Math.PI * 4)) * 26;
      K.hit(0.85, 'roca', { star: 64, n: 14, ring: 80, a: -1.57, open: 2.4, shake: 9 });
    },
  ),
  'secret-power': ofPieces(
    1.7,
    5030,
    [
      [0.1, 'typeNormal'],
      [0.68, 'heavyBlow'],
    ],
    () => {
      K.dk(0.45);
      K.icon('duda', 'psi', 0.05, 0.5, { w: 'A', r: 16, dy: -82 });
      X.R(0.66, { in: 0.28 });
      K.aura('psi', { t0: 0.1, t1: 0.8, n: 20 });
      K.hit(0.68, 'psi', { star: 60, n: 10, ring: 80, shake: 7 });
      K.shots('duda', 'oro', {
        w: 'D',
        to: 'D',
        n: 5,
        t0: 0.7,
        gap: 0.01,
        fl: 0.6,
        spr: 160,
        arc: 50,
        r: 11,
        face: 0,
        pop: 0,
      });
    },
  ),
  'skull-bash': skullBash,
  'smelling-salts': ofPieces(
    1.6,
    4407,
    [
      [0.1, 'typeNormal'],
      [0.6, 'punch'],
    ],
    () => {
      K.dk(0.25);
      X.R(0.52);
      for (const k of [-1, 1])
        K.strike('palma', 'luz', 0.42, 0.6, { r: 24, q: k > 0 ? 0 : Math.PI, dist: 60 });
      K.hit(0.6, 'luz', { star: 54, n: 0, ring: 70, sp: 14 });
      K.clouds('luz', { t0: 0.62, t1: 1.3, n: 6, r: 9 });
      K.icon('rayo', 'elec', 0.1, 0.58, { r: 13, dy: -58 });
      K.icon('aviso', 'oro', 0.75, 1.25, { r: 14, dy: -62 });
    },
  ),
  'sonic-boom': ofPieces(
    1.4,
    721,
    [
      [0.1, 'typeNormal'],
      [0.58, 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.3);
      const u = span(t, 0.25, 0.58);
      if (u > 0 && u < 1)
        for (let k = 0; k < 3; k++) {
          const f = u - k * 0.1;
          if (f > 0)
            K.ln(
              X.arc(
                mix(A.mx, D.x, f) - z * 30,
                mix(A.my, D.y, f),
                38,
                z > 0 ? -1.1 : Math.PI - 1.1,
                z > 0 ? 1.1 : Math.PI + 1.1,
              ),
              9 - k * 2.5,
              'luz',
              1 - k * 0.3,
            );
        }
      K.hit(0.58, 'luz', { star: 50, n: 0, ring: 90, sp: 16, shake: 7 });
      K.rings('luz', { w: 'D', t0: 0.6, n: 2, R1: 100 });
    },
  ),
  'spike-cannon': ofPieces(
    1.6,
    1468,
    [
      [0.1, 'typeNormal'],
      [0.41, 'volley'],
      [0.56, 'volley'],
      [0.71, 'volley'],
      [0.86, 'volley'],
      [1.01, 'impact'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.35);
      K.size('A', 1.06, 0.1, 0.9);
      for (let i = 0; i < 5; i++) {
        const T = 0.15 + i * 0.15;
        K.shots('pua', 'metal', {
          n: 1,
          t0: T,
          fl: 0.26,
          r: 18,
          spr: 0,
          to: [D.x, D.y + (i - 2) * 17],
          arc: 0,
          face: 1.57,
          pop: 0,
        });
        K.hit(T + 0.26, 'metal', {
          w: [D.x, D.y + (i - 2) * 17],
          star: 32,
          n: 0,
          sp: 10,
          ring: 40,
          push: 6,
        });
      }
    },
  ),
  'tail-slap': ofPieces(
    1.7,
    7266,
    [
      [0.1, 'typeNormal'],
      [0.42, 'volley'],
      [0.57, 'volley'],
      [0.72, 'volley'],
      [0.87, 'volley'],
      [1.02, 'blow'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.25);
      X.R(0.36, { stay: 0.85 });
      for (let i = 0; i < 5; i++) {
        const T = 0.42 + i * 0.15,
          k = i % 2 ? 1 : -1,
          u = span(t, T - 0.1, T + 0.08);
        if (u > 0 && u < 1)
          for (let n = 0; n < 9; n++) {
            const q = (k > 0 ? 0 : Math.PI) + k * (-1.2 + 2.4 * u) - n * 0.1 * k;
            K.pf(D.x + Math.cos(q) * 50, D.y + Math.sin(q) * 36, 12 - n, 1, 'luz');
          }
        K.hit(T, 'luz', {
          n: 0,
          star: 28,
          ring: 34,
          sp: 6,
          push: 5,
          shake: 3,
          w: [D.x, D.y + (i - 2) * 12],
        });
      }
    },
  ),
  'techno-blast': ofPieces(
    2.2,
    7633,
    [
      [0, 'charge'],
      [0.68, 'typeNormal'],
      [0.84, 'explosion'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.65);
      for (let i = 0; i < 5; i++) {
        const q = K.env(0.05 + i * 0.05, 0.8);
        K.gl(
          'hexa',
          A.mx + z * i * 9,
          A.my,
          (12 + i * 5) * q,
          t * 3,
          i % 2 ? 'rosa' : 'metal',
          0.8,
        );
      }
      K.gather('rosa', 0.05, 0.6, { w: 'M', R: 90 });
      K.beam('rosa', 0.68, 1.5, { w: 21, over: 110 });
      for (let i = 0; i < 9; i++) {
        const u = (t * 2.6 + i / 9) % 1,
          f = K.env(0.7, 1.45);
        K.ln(X.arc(mix(A.mx, D.x, u), mix(A.my, D.y, u), 24, 0, TAU, 1.3, 6), 3 * f, 'aural');
      }
      X.big(0.84, 'rosa', { star: 56 });
    },
  ),
  'tera-blast': ofPieces(
    2.2,
    10174,
    [
      [0, 'charge'],
      [0.68, 'typeNormal'],
      [0.85, 'explosion'],
    ],
    (_t, _s, A) => {
      K.dk(0.65);
      const w = K.env(0.05, 1.6, 0.3, 0.3);
      for (let i = 0; i < 7; i++) {
        const q = Math.PI + ((i + 0.5) / 7) * Math.PI;
        K.gl(
          'cristal',
          A.x + Math.cos(q) * 44,
          A.y - 56 + Math.sin(q) * 26,
          19 * w,
          q + 1.57,
          (['aural', 'rosa', 'oro', 'luz', 'cura', 'psi', 'aural'] as const)[i],
        );
      }
      K.gather('aural', 0.1, 0.65, { w: 'M', k: 'gema', r: 7, R: 100, n: 16 });
      K.beam('aural', 0.68, 1.45, { w: 17, over: 90 });
      K.shots('gema', 'rosa', {
        n: 14,
        t0: 0.68,
        gap: 0.05,
        fl: 0.26,
        r: 11,
        spin: 8,
        spr: 50,
        pop: 0,
      });
      X.big(0.85, 'aural', { star: 74, n: 14 });
    },
  ),
  'tera-starstorm': ofPieces(
    2.4,
    11531,
    [
      [0.1, 'typeNormal'],
      [0.88, 'volley'],
      [1.06, 'volley'],
      [1.24, 'volley'],
      [1.42, 'volley'],
      [1.58, 'explosion'],
    ],
    (t, s, _A, D) => {
      K.dk(0.75);
      for (let i = 0; i < 12; i++)
        K.gl(
          'gema',
          ((256 + Math.cos((i / 12) * TAU + t) * 150) * s.w) / 512,
          ((60 + Math.sin((i / 12) * TAU + t) * 38) * s.h) / 238,
          12 * K.env(0.05 + i * 0.02, 1.7),
          i,
          (['rojo', 'oro', 'cura', 'aural', 'psi', 'rosa'] as const)[i % 6],
          1,
          1,
        );
      for (let i = 0; i < 8; i++) {
        const T = 0.6 + i * 0.09,
          u = inn(span(t, T, T + 0.28)),
          q = (i / 8) * TAU;
        if (u > 0 && u < 1)
          for (let k = 0; k < 5; k++)
            K.gl(
              k ? 'gema' : 'estrella',
              mix(
                ((256 + Math.cos(q) * 150) * s.w) / 512,
                D.x + (rnd(i) - 0.5) * 100,
                u - k * 0.04,
              ),
              mix(
                ((60 + Math.sin(q) * 38) * s.h) / 238,
                D.foot - 20 - rnd(i + 3) * 60,
                u - k * 0.04,
              ),
              17 - k * 3,
              u * 9,
              (['rojo', 'oro', 'cura', 'aural', 'psi', 'rosa'] as const)[i % 6],
            );
        K.hit(T + 0.28, 'luz', {
          w: [D.x + (rnd(i) - 0.5) * 100, D.foot - 20 - rnd(i + 3) * 60],
          n: 0,
          star: 32,
          sp: 12,
          ring: 44,
          push: 3,
          shake: 5,
        });
      }
      X.big(1.58, 'luz', { R: 165, star: 96, ring: 170, n: 0, sp: 34 });
    },
  ),
  'terrain-pulse': ofPieces(
    1.9,
    9993,
    [
      [0.1, 'typeNormal'],
      [0.82, 'impact'],
    ],
    (t, s, A, D) => {
      K.dk(0.45);
      for (let i = 0; i < 16; i++) {
        const u = span(t, 0.05 + i * 0.015, 0.5 + i * 0.015),
          x = ((16 + i * 32) * s.w) / 512;
        if (u > 0 && u < 1)
          K.F(
            mix(x, A.mx, inn(u)),
            mix((228 * s.h) / 238, A.my, inn(u)),
            8,
            0.2,
            (['cura', 'elec', 'hada', 'psi'] as const)[i % 4],
          );
      }
      K.ball('cura', 0.52, 0.82, { r: 22, grow: 0.4, tail: 7 });
      for (let k = 0; k < 4; k++) {
        const f = span(t, 0.52, 0.82);
        if (f > 0 && f < 1)
          K.ln(
            X.arc(mix(A.mx, D.x, f), mix(A.my, D.y, f), 28 + k * 5, t * 8 + k, t * 8 + k + 2),
            3.4,
            (['cura', 'elec', 'hada', 'psi'] as const)[k],
          );
      }
      K.hit(0.82, 'cura', { R: 115, star: 54, n: 16, ring: 110, shake: 7 });
    },
  ),
  'trump-card': ofPieces(
    1.8,
    5653,
    [
      [0.1, 'typeNormal'],
      [0.72, 'volley'],
      [0.86, 'volley'],
      [1, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.5);
      for (let i = 0; i < 5; i++) {
        const q = -1.57 + (i - 2) * 0.34,
          u = out(span(t, 0.08 + i * 0.04, 0.3 + i * 0.04)),
          k = inn(span(t, 0.5 + i * 0.07, 0.72 + i * 0.07));
        if (k < 1)
          K.gl(
            'carta',
            mix(A.x + Math.cos(q) * 76 * u, D.x, k),
            mix(A.y - 10 + Math.sin(q) * 76 * u, D.y + (i - 2) * 12, k),
            19 * u,
            mix((i - 2) * 0.3, 9, k),
            i === 4 ? 'oro' : 'luz',
          );
        K.hit(0.72 + i * 0.07, i === 4 ? 'oro' : 'luz', {
          w: [D.x, D.y + (i - 2) * 12],
          star: i === 4 ? 70 : 28,
          n: 0,
          ring: i === 4 ? 100 : 40,
          sp: 8,
          push: 5,
          flash: i === 4 ? 0.35 : 0,
        });
      }
    },
  ),
  'veevee-volley': ofPieces(
    1.8,
    9445,
    [
      [0.1, 'typeNormal'],
      [0.72, 'heavyBlow'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.25);
      for (let i = 0; i < 3; i++)
        K.icon('corazon', 'hada', 0.05 + i * 0.07, 0.6, {
          w: 'A',
          r: 11,
          dx: (i - 1) * 26,
          dy: -78,
        });
      X.R(0.7, { in: 0.3, arc: 26 });
      K.ghosts(0.45, 0.75, 3, 20, 'oro');
      K.hit(0.72, 'oro', { star: 80, n: 0, ring: 120, sp: 24, flash: 0.4, shake: 9 });
      for (let i = 0; i < 10; i++) {
        const q = (i / 10) * TAU,
          k = out(span(t, 0.73, 1.3));
        if (t > 0.73 && t < 1.5)
          K.gl(
            i % 2 ? 'corazon' : 'estrella',
            D.x + Math.cos(q) * 90 * k,
            D.y + Math.sin(q) * 70 * k,
            12 * (1 - span(t, 1.2, 1.5)),
            0,
            i % 2 ? 'hada' : 'oro',
          );
      }
    },
  ),
  'weather-ball': ofPieces(
    1.9,
    5304,
    [
      [0.1, 'typeNormal'],
      [0.83, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.4);
      const c1 = (['w', 'agua', 'hielo', 'arena'] as const)[Math.floor(t * 10) % 4],
        u = span(t, 0.1, 0.45),
        k = inn(span(t, 0.52, 0.82));
      if (t < 0.83 && t > 0.08) {
        const x = mix(A.x, D.x, k),
          q = mix(A.y - 30 - 70 * u, D.y, k);
        for (let i = 0; i < 7; i++)
          K.F(x + Math.cos(i) * 10, q + Math.sin(i) * 10, 19 * u, 0.1, c1);
      }
      K.hit(0.83, 'luz', { R: 115, star: 60, n: 0, ring: 100, sp: 20, flash: 0.3 });
      (['lucha', 'agua', 'hielo', 'arena'] as const).forEach((q, i) =>
        K.burst(0.84, D.x, D.y, { n: 6, R: 100, size: 11, p: q, ang: i * 1.57, open: 1.4 }),
      );
    },
  ),
  'wring-out': ofPieces(
    1.8,
    5759,
    [
      [0.1, 'typeNormal'],
      [0.8, 'blow'],
    ],
    (t, s, _A, D) => {
      K.dk(0.35);
      X.R(0.45, { stay: 0.85 });
      const k = Math.sin(t * 9) * 0.3 * K.env(0.5, 1.25);
      s.d.rot = k;
      for (let i = 0; i < 5; i++)
        K.ln(
          Array.from({ length: 9 }, (_, n) => [
            D.x - 48 + n * 12,
            D.y - 40 + i * 20 + Math.sin(n * 0.8 + i + t * 9) * 8,
          ]),
          5 * K.env(0.45, 1.25),
          i % 2 ? 'rosa' : 'luz',
        );
      K.rain('gota', 'agua', { t0: 0.6, t1: 1.2, n: 12, r: 7, h: 0, slant: 0, W: 80 });
      K.size('D', 0.88, 0.6, 1.25);
      K.hit(0.8, 'luz', { star: 46, n: 0, ring: 60, sp: 10, shake: 6 });
    },
  ),
  'razor-wind:1': charging(
    1.3,
    'viento',
    [
      [0.05, 'typeFlying'],
      [0.3, 'charge'],
    ],
    blades,
  ),
  'razor-wind:wait': holding('viento', blades),
  'razor-wind:2': secondTurn(razorWind, 0.85, [
    [0.05, 'typeFlying'],
    [0.27, 'cut'],
    [0.39, 'cut'],
  ]),
  'skull-bash:1': charging(
    1.3,
    'luz',
    [
      [0.03, 'typeNormal'],
      [0.15, 'charge'],
    ],
    crouched,
  ),
  'skull-bash:wait': holding('luz', crouched),
  'skull-bash:2': secondTurn(skullBash, 0.85, [
    [0.05, 'typeNormal'],
    [0.3, 'heavyBlow'],
  ]),
  'bide:1': ofPieces(
    1.2,
    31,
    [
      [0.05, 'charge'],
      [0.3, 'holdBack'],
    ],
    (_t, s) => {
      K.dk(0.35);
      s.a.s *= 1 + 0.05 * K.env(0.1, 1.1);
      K.sway(0.1, 1, 1.6, 60);
      K.rings('rojo', { t0: 0.1, n: 3, gap: 0.22, R0: 90, R1: 24 });
      K.tint('A', 'rojo', 0.4, 0.1, 1.1);
    },
  ),
  'bide:2': secondTurn(bide, 0.6, [
    [0.05, 'typeNormal'],
    [0.32, 'impact'],
    [0.4, 'explosion'],
  ]),
} satisfies Record<string, OwnMove>;
