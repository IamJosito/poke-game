import { Draw, OwnMove } from '../frame';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';
import { charged, charging, holding, part, resting, unleashed } from './turns';

/** The sunbeams Solar Blade takes in */
const sunbeams: Draw = (t, _s, A) => {
  for (let i = 0; i < 5; i++)
    K.ln(
      [
        [A.x - 80 + i * 40, -10],
        [A.x, A.y],
      ],
      3,
      'oro',
      span(t, 0.2, 0.7) * (0.4 + 0.15 * Math.sin(t * Math.PI * 2 + i)),
      1,
    );
};

const MOVES: Record<string, OwnMove> = {
  'apple-acid': ofPieces(
    1.8,
    3324,
    [
      [0.1, 'typeGrass'],
      [0.6, 'impact'],
      [1.1, 'statFall'],
    ],
    () => {
      K.dk(0.35);
      K.ball('rojo', 0.2, 0.6, { r: 20, k: 'bola', arc: 70, tail: 3 });
      K.hit(0.6, 'acido', { R: 115, n: 28, star: 0, ring: 60 });
      K.rain('gota', 'acido', { t0: 0.65, t1: 1.3, n: 14, r: 8, h: 10, slant: 0, W: 90 });
      K.tint('D', 'acido', 0.5, 0.7, 1.6);
      X.down(1, 'rosa', 1.1, 1.75);
    },
  ),
  'branch-poke': ofPieces(
    1.3,
    3218,
    [
      [0.1, 'typeGrass'],
      [0.42, 'blow'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.2);
      X.R(0.4, { in: 0.22 });
      const u = inn(span(t, 0.26, 0.42));
      if (t > 0.2 && t < 0.7) {
        const w = 1 - span(t, 0.55, 0.7);
        K.ln(
          [
            [D.x - z * 90, D.y + 8],
            [D.x - z * 40 * (1 - u) + z * 4, D.y],
          ],
          7 * w,
          'lodo',
        );
        K.gl('hoja', D.x - z * 50, D.y - 6, 11 * w, z, 'planta');
      }
      K.hit(0.42, 'planta', { star: 38, n: 6 });
    },
  ),
  chloroblast: ofPieces(
    2.3,
    3903,
    [
      [0, 'charge'],
      [0.6, 'typeGrass'],
      [0.76, 'explosion'],
    ],
    () => {
      K.dk(0.65);
      K.aura('planta', { t0: 0.05, t1: 1.1, size: 17, n: 40 });
      K.beam('planta', 0.6, 1.5, { w: 26, over: 120, amp: 5 });
      K.beam('acido', 0.64, 1.45, { w: 13, over: 120, amp: 7 });
      K.quake(0.6, 1.5, 6);
      X.big(0.76, 'planta', { star: 0, R: 170 });
      X.recoil(1.65, 'cura');
    },
  ),
  'cotton-guard': ofPieces(
    1.7,
    1879,
    [
      [0.1, 'typeGrass'],
      [0.8, 'statRiseHigh'],
    ],
    (t, _s, A) => {
      K.dk(0.15);
      for (let i = 0; i < 13; i++) {
        const q = (i / 13) * TAU,
          u = out(span(t, 0.1 + i * 0.02, 0.45 + i * 0.02)) * (1 - span(t, 1.4, 1.65));
        K.pf(
          A.x + Math.cos(q) * 52 * u,
          A.y + 6 + Math.sin(q) * 50 * u,
          19 * u,
          1,
          'luz',
          Math.sin(q) < 0,
        );
      }
      K.size('A', 1.05, 0.3, 1.5);
      X.up(3, 'metal', 0.8, 1.62);
    },
  ),
  'cotton-spore': ofPieces(
    1.8,
    372,
    [
      [0.1, 'typeGrass'],
      [1.05, 'statFallLow'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.15);
      K.shots('nube', 'luz', {
        n: 12,
        t0: 0.12,
        gap: 0.06,
        fl: 0.7,
        r: 13,
        arc: 30,
        spr: 120,
        face: 0,
        pop: 0,
      });
      for (let i = 0; i < 7; i++)
        K.gl(
          'nube',
          D.x + (rnd(i) - 0.5) * 80,
          D.y + (rnd(i + 4) - 0.5) * 80,
          14 * K.env(0.7 + i * 0.05, 1.6),
          0,
          'luz',
        );
      X.down(2, 'aural', 1.05, 1.75);
    },
  ),
  'drum-beating': ofPieces(
    2,
    2975,
    [
      [0.1, 'typeGrass'],
      [0.45, 'impact'],
      [0.7, 'impact'],
      [0.95, 'impact'],
      [1.25, 'statFall'],
    ],
    (_t, _s, A, D, z) => {
      K.dk(0.35);
      K.gl('tambor', A.x + z * 44, A.foot - 14, 24 * K.env(0.05, 1.6), 0, 'lodo');
      for (const T of [0.15, 0.4, 0.65]) {
        K.hop(T, T + 0.18, 9);
        K.rings('oro', { w: [A.x + z * 44, A.foot - 26], t0: T + 0.1, n: 1, R1: 46, sq: 0.4 });
      }
      [0.45, 0.7, 0.95].forEach((T, i) => {
        K.spikes('hoja', 'planta', { t0: T, n: 5, h: 34 + i * 8, W: 60 + i * 40, len: 0.5 });
        K.hit(T, 'planta', { w: [D.x, D.foot - 10], a: -1.57, open: 2, n: 6, star: 28 + i * 9 });
      });
      X.down(1, 'aural', 1.25, 1.95);
    },
  ),
  'energy-ball': ofPieces(
    1.8,
    1026,
    [
      [0.05, 'typeGrass'],
      [0.78, 'impact'],
    ],
    () => {
      K.dk(0.5);
      K.gather('planta', 0.05, 0.5, { w: 'M', R: 90, n: 24 });
      K.ball('planta', 0.5, 0.78, { r: 23, grow: 0.42, tail: 9 });
      K.hit(0.78, 'planta', { R: 125, n: 28, size: 13, star: 54, ring: 110, flash: 0.4, shake: 7 });
    },
  ),
  'flower-trick': ofPieces(
    2,
    4208,
    [
      [0.1, 'typeGrass'],
      [1, 'explosion'],
    ],
    (t, _s, A, D) => {
      K.dk(0.45);
      const u = span(t, 0.15, 0.6);
      if (t < 1 && t > 0.1) {
        const x = mix(A.mx, D.x, soft(u)),
          q = mix(A.my, D.y - 10, soft(u)) - Math.sin(u * Math.PI) * 60;
        for (let i = 0; i < 5; i++)
          K.gl(
            'flor',
            x + Math.cos(i * 1.26) * 13,
            q + Math.sin(i * 1.26) * 11,
            12,
            0,
            (['rosa', 'hada', 'oro', 'aural', 'cura'] as const)[i],
          );
        K.gl('aviso', x, q - 30, 10 * K.env(0.7, 1), 0, 'rojo');
      }
      K.hit(1, 'rosa', { R: 130, n: 0, star: 74, ring: 120, flash: 0.5, shake: 8 });
      for (let i = 0; i < 16; i++) {
        const q = (i / 16) * TAU,
          k = out(span(t, 1, 1.6));
        if (t > 1 && t < 1.8)
          K.gl(
            i % 2 ? 'petalo' : 'flor',
            D.x + Math.cos(q) * 120 * k,
            D.y + Math.sin(q) * 90 * k + 30 * k * k,
            11 * (1 - span(t, 1.4, 1.8)),
            t * 6,
            (['rosa', 'oro', 'aural'] as const)[i % 3],
          );
      }
    },
  ),
  'forests-curse': ofPieces(2, 2047, [[0.1, 'typeGrass']], (t, _s, _A, D) => {
    K.dk(0.7);
    for (let i = 0; i < 7; i++) {
      const u = out(span(t, 0.15 + i * 0.05, 0.6 + i * 0.05)),
        w = 1 - span(t, 1.6, 1.85),
        x = D.x + (i - 3) * 24;
      K.ln(
        [
          [x, D.foot],
          [x + Math.sin(i * 2) * 14, D.foot - 60 * u],
          [D.x + (i - 3) * 9, D.foot - 116 * u],
        ],
        6 * w,
        i % 2 ? 'lodo' : 'planta',
        1,
        i % 2,
      );
    }
    for (const q of [-1, 1]) K.gl('ojo', D.x + q * 26, D.y - 70, 14 * K.env(0.7, 1.7), 0, 'cura');
    K.tint('D', 'planta', 0.6, 0.7, 1.9, 1);
  }),
  'frenzy-plant': ofPieces(
    2.3,
    783,
    [
      [0.1, 'typeGrass'],
      [0.92, 'explosion'],
    ],
    (t, _s, A, D) => {
      K.dk(0.6);
      K.quake(0.15, 1.7, 6);
      for (let i = 0; i < 6; i++) {
        const T = 0.2 + i * 0.09,
          u = out(span(t, T, T + 0.5)),
          w = 1 - span(t, 1.8, 2.1),
          n = 20;
        if (u > 0)
          K.ln(
            Array.from({ length: n }, (_, k) => {
              const f = (k / (n - 1)) * u;
              return [
                mix(A.x, D.x + (i - 2.5) * 16, f),
                mix(A.foot, D.foot, f) - Math.abs(Math.sin(f * 9 + i)) * (30 + i * 12) * (0.4 + f),
              ];
            }),
            11 * w,
            i % 2 ? 'planta' : 'lodo',
            1,
            i % 2,
          );
      }
      K.spikes('pua', 'planta', { t0: 0.75, n: 9, h: 46, W: 170, len: 1 });
      X.big(0.92, 'planta', { R: 160, a: -1.57, open: 2.4 });
    },
  ),
  'grass-knot': ofPieces(
    1.7,
    1132,
    [
      [0.1, 'typeGrass'],
      [0.74, 'explosion'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.3);
      const u = out(span(t, 0.15, 0.45)),
        w = 1 - span(t, 1.35, 1.55);
      for (const q of [-1, 1])
        K.ln(
          X.arc(
            D.x + q * 26,
            D.foot - 4,
            34,
            q > 0 ? 0 : Math.PI,
            q > 0 ? -Math.PI * u : Math.PI + Math.PI * u,
            0.8,
          ),
          7 * w,
          'planta',
        );
      s.d.rot = z * 1.3 * inn(span(t, 0.5, 0.72)) * (1 - soft(span(t, 1.15, 1.5)));
      s.d.y += 18 * K.env(0.6, 1.45);
      K.hit(0.74, 'planta', {
        w: [D.x, D.foot - 10],
        star: 44,
        n: 10,
        shake: 9,
        a: -1.57,
        open: 2.4,
      });
      K.clouds('arena', { w: [D.x, D.foot], t0: 0.75, t1: 1.5, n: 6, H: 6, r: 11 });
    },
  ),
  'grass-pledge': ofPieces(
    2,
    1468,
    [
      [0.1, 'typeGrass'],
      [0.82, 'explosion'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.45);
      K.hop(0.05, 0.3, 12);
      for (let i = 0; i < 5; i++) {
        const T = 0.35 + i * 0.1,
          x = mix(A.x + z * 50, D.x, i / 4),
          q = mix(A.foot, D.foot, i / 4),
          u = out(span(t, T, T + 0.16)) * (1 - span(t, T + 0.6, T + 0.8));
        for (let k = 0; k < 6; k++)
          K.gl(
            'hoja',
            x + (k % 2 ? 9 : -9),
            q - k * 17 * u,
            16 * u,
            k % 2 ? 0.5 : -0.5,
            k % 3 ? 'planta' : 'cura',
            1,
            i % 2,
          );
      }
      K.hit(0.82, 'planta', { a: -1.57, open: 1.4, R: 130, n: 26, star: 40 });
      K.rings('cura', { w: [D.x, D.foot - 4], t0: 0.8, n: 3, sq: 0.3, R1: 110 });
    },
  ),
  'grass-whistle': ofPieces(2, 677, [[0.1, 'typeGrass']], (t, _s, A, D, z) => {
    K.dk(0.25);
    K.gl('hoja', A.mx + z * 8, A.my, 16 * K.env(0.05, 1.6), z * 1.2, 'planta');
    for (let k = 0; k < 2; k++)
      K.ln(
        Array.from({ length: 26 }, (_, i) => {
          const w = (i / 25) * span(t, 0.15, 0.6);
          return [mix(A.mx, D.x, w), mix(A.my, D.y - 20, w) + Math.sin(w * 14 - t * 8 + k) * 14];
        }),
        2.6 * K.env(0.15, 1.5),
        k ? 'cura' : 'luz',
        0.8,
      );
    K.shots('nota', 'cura', { n: 7, t0: 0.2, gap: 0.15, fl: 0.6, r: 11, face: 0, spr: 60 });
    K.icon('zeta', 'aural', 1.1, 1.95, { r: 15, dx: 26, dy: -56, mode: 'float' });
  }),
  'grassy-glide': ofPieces(
    1.5,
    3660,
    [
      [0.1, 'typeGrass'],
      [0.5, 'blow'],
    ],
    (t, _s, A, D) => {
      K.dk(0.2);
      for (let i = 0; i < 12; i++)
        K.gl(
          'hoja',
          mix(A.x, D.x, i / 11),
          mix(A.foot, D.foot, i / 11) - 5,
          10 * K.env(0.08 + i * 0.02, 1.1),
          (i % 2 ? 0.5 : -0.5) + Math.sin(t * 14 + i) * 0.3,
          'planta',
          1,
          1,
        );
      X.R(0.48, { in: 0.28, arc: 0 });
      K.ghosts(0.2, 0.5, 3, 20, 'planta');
      K.hit(0.5, 'planta', { star: 50, n: 14, shake: 6 });
    },
  ),
  'grav-apple': ofPieces(
    1.9,
    3461,
    [
      [0.1, 'typeGrass'],
      [0.82, 'explosion'],
      [1.15, 'statFall'],
    ],
    (t, s, _A, D) => {
      K.dk(0.5);
      K.wash('psi', 0.14, 0.1, 1.5);
      const u = inn(span(t, 0.4, 0.82));
      if (t < 0.84) {
        K.gl('bola', D.x, mix(-50, D.y - 30, u), 40, 0, 'rojo');
        K.gl('hoja', D.x + 14, mix(-92, D.y - 74, u), 16, 0.8, 'planta');
      }
      K.hit(0.82, 'rojo', { a: 1.57, open: 2.4, R: 120, star: 74, n: 14, ring: 110, shake: 12 });
      s.d.s *= 1 - 0.24 * K.env(0.82, 1.3, 0.04, 0.25);
      X.down(1, 'metal', 1.15, 1.8);
    },
  ),
  'horn-leech': ofPieces(
    1.9,
    1543,
    [
      [0.1, 'typeGrass'],
      [0.66, 'sting'],
      [1.2, 'healing'],
    ],
    () => {
      K.dk(0.45);
      X.R(0.64, { gap: 46 });
      K.strike('cuerno', 'planta', 0.44, 0.66, { r: 40, dist: 110 });
      K.hit(0.66, 'planta', { star: 54, n: 14, ring: 70, shake: 7 });
      K.drain('cura', { n: 12, t0: 0.85, t1: 1.3, r: 8 });
      K.heal(1.2, 1.85);
    },
  ),
  'ivy-cudgel': ofPieces(
    1.9,
    4694,
    [
      [0.1, 'typeGrass'],
      [0.75, 'heavyBlow'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.45);
      X.R(0.7, { arc: 40, in: 0.4 });
      const u = inn(span(t, 0.55, 0.75));
      if (t > 0.2 && t < 1.05) {
        const w = K.env(0.2, 1.05, 0.15, 0.15),
          Q = mix(-2.4, 0.3, u);
        const x = D.x - z * 50,
          q = D.y + 10;
        K.ln(
          [
            [x, q],
            [x + z * Math.cos(Q) * -66 * (u < 0.5 ? 1 : -1), q + Math.sin(Q) * 80],
          ],
          15 * w,
          'planta',
        );
      }
      K.strike('mascara', 'cura', 0.1, 0.4, { r: 20, dx: -z * 180, dy: 30, dist: 0, hold: 0.2 });
      K.hit(0.75, 'planta', { star: 66, n: 20, ring: 90, R: 110, shake: 9, flash: 0.3 });
      K.shots('hoja', 'planta', {
        w: 'D',
        to: 'D',
        n: 10,
        t0: 0.76,
        gap: 0.01,
        fl: 0.5,
        spr: 200,
        arc: 50,
        r: 11,
        spin: 8,
        pop: 0,
      });
    },
  ),
  'jungle-healing': ofPieces(
    2,
    3859,
    [
      [0.1, 'typeGrass'],
      [0.7, 'healing'],
    ],
    (t, _s, A) => {
      K.dk(0.3);
      for (let i = 0; i < 9; i++) {
        const u = out(span(t, 0.1 + i * 0.04, 0.5 + i * 0.04)) * (1 - span(t, 1.6, 1.9));
        K.gl(
          'hoja',
          A.x + (i - 4) * 26,
          A.foot - 10 - 30 * (i % 3) * u,
          24 * u,
          (i - 4) * 0.22,
          i % 2 ? 'planta' : 'cura',
          1,
          1,
        );
      }
      K.wash('cura', 0.18, 0.3, 1.8);
      K.rise('flor', 'rosa', { t0: 0.4, n: 8, r: 8 });
      K.heal(0.7, 1.95);
    },
  ),
  'leaf-tornado': ofPieces(
    2,
    1742,
    [
      [0.1, 'typeGrass'],
      [0.7, 'impact'],
      [1.2, 'impact'],
    ],
    (t, s) => {
      K.dk(0.4);
      K.tornado('planta', {
        t0: 0.2,
        t1: 1.8,
        R0: 22,
        R1: 76,
        h: 1.5,
        turns: 3.5,
        k: 'hoja',
        r: 11,
        n: 56,
      });
      s.d.rot = Math.sin(t * 9) * 0.15 * K.env(0.4, 1.7);
      K.hit(0.7, 'planta', { star: 0, n: 0, ring: 90 });
      K.hit(1.2, 'planta', { star: 44, n: 8, ring: 90 });
    },
  ),
  leafage: ofPieces(
    1.4,
    2409,
    [
      [0.1, 'typeGrass'],
      [0.46, 'volley'],
      [0.59, 'volley'],
    ],
    () => {
      K.dk(0.2);
      K.shots('hoja', 'planta', {
        n: 9,
        t0: 0.1,
        gap: 0.045,
        fl: 0.36,
        r: 10,
        spin: 8,
        arc: 20,
        spr: 60,
      });
    },
  ),
  'magical-leaf': ofPieces(
    1.8,
    920,
    [
      [0.05, 'typeGrass'],
      [0.95, 'impact'],
    ],
    () => {
      K.dk(0.45);
      K.orbit('hoja', 'rosa', { n: 8, R: 64, r: 11, t0: 0.05, t1: 0.5, spin: 4 });
      (['rosa', 'aural', 'oro'] as const).forEach((q, i) =>
        K.shots('hoja', q, {
          n: 6,
          t0: 0.3 + i * 0.05,
          gap: 0.08,
          fl: 0.5,
          r: 11,
          arc: [70, -40, 10][i],
          spr: 60,
          spin: 9,
          pop: 0.5,
        }),
      );
      K.hit(0.95, 'rosa', { star: 46, n: 6, ring: 90, sp: 18 });
    },
  ),
  'matcha-gotcha': ofPieces(
    2,
    4513,
    [
      [0.1, 'typeGrass'],
      [0.75, 'impact'],
    ],
    (_t, _s, A, _D, z) => {
      K.dk(0.4);
      K.gl('tambor', A.mx, A.my + 4, 20 * K.env(0.05, 1.3), z * 0.5, 'lodo');
      K.jet('planta', { t0: 0.4, t1: 1.25, r0: 7, r1: 19, spr: 50, n: 46, arc: 22 });
      K.clouds('viento', { t0: 0.7, t1: 1.8, n: 9, W: 120, r: 12 });
      K.hit(0.75, 'planta', { star: 0, R: 95, n: 18 });
      K.drain('cura', { n: 9, t0: 1.2, t1: 1.5, r: 7 });
    },
  ),
  'needle-arm': ofPieces(
    1.6,
    447,
    [
      [0.1, 'typeGrass'],
      [0.56, 'punch'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.35);
      X.R(0.54);
      K.strike('puno', 'planta', 0.36, 0.56, { r: 32 });
      K.hit(0.56, 'planta', { star: 48, n: 6 });
      for (let i = 0; i < 11; i++) {
        const q = (i / 11) * TAU,
          u = out(span(t, 0.56, 0.85));
        if (t > 0.56 && t < 1.15)
          K.gl(
            'aguja',
            D.x + Math.cos(q) * (24 + 70 * u),
            D.y + Math.sin(q) * (24 + 60 * u),
            14,
            q + 1.57,
            'planta',
            1 - span(t, 0.85, 1.15),
          );
      }
    },
  ),
  'sappy-seed': ofPieces(
    2,
    2776,
    [
      [0.1, 'typeGrass'],
      [0.8, 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.35);
      K.quake(0.3, 1.2, 3);
      for (let i = 0; i < 5; i++) {
        const x = mix(A.x + z * 40, D.x, i / 4),
          q = mix(A.foot, D.foot, i / 4),
          u = out(span(t, 0.15 + i * 0.11, 0.45 + i * 0.11)) * (1 - span(t, 1.5, 1.75));
        K.ln(
          [
            [x, q],
            [x, q - 62 * u],
          ],
          8 * u,
          'lodo',
          1,
          i % 2,
        );
        K.gl('hoja', x - 12 * u, q - 64 * u, 17 * u, -0.8, 'planta', 1, i % 2);
        K.gl('hoja', x + 12 * u, q - 64 * u, 17 * u, 0.8, 'planta', 1, i % 2);
      }
      K.hit(0.8, 'planta', { R: 105, star: 46, n: 16 });
      K.shots('semilla', 'cura', {
        w: 'D',
        to: 'D',
        n: 6,
        t0: 0.85,
        gap: 0.03,
        fl: 0.5,
        spr: 90,
        arc: 70,
        r: 9,
        pop: 0,
      });
    },
  ),
  'seed-flare': ofPieces(
    2.2,
    1269,
    [
      [0.05, 'typeGrass'],
      [0.95, 'explosion'],
      [1.15, 'explosion'],
      [1.5, 'statFallLow'],
    ],
    () => {
      K.dk(0.6);
      K.gather('cura', 0.05, 0.8, { R: 150, n: 40, r: 4 });
      K.aura('cura', { t0: 0.2, t1: 1, size: 15 });
      K.rise('petalo', 'rosa', { t0: 0.1, t1: 1, n: 12, r: 9 });
      K.hit(0.95, 'cura', { w: 'A', star: 90, ring: 160, n: 20, R: 150, flash: 0.7, push: 0 });
      K.rings('cura', { t0: 0.97, n: 3, R1: 330, len: 0.7, sq: 0.7 });
      K.hit(1.15, 'planta', { R: 130, n: 30, star: 60, ring: 110 });
      X.down(2, 'rosa', 1.5, 2.15);
    },
  ),
  'snap-trap': ofPieces(
    1.7,
    3019,
    [
      [0.1, 'typeGrass'],
      [0.6, 'impact'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.35);
      const u = inn(span(t, 0.42, 0.6)),
        w = K.env(0.1, 1.45);
      for (const q of [-1, 1]) {
        K.ln(
          X.arc(D.x, D.foot - 4, 56, 1.57 - q * 1.57, 1.57 - q * mix(1.57, 4.2, u), 0.8),
          8 * w,
          'metal',
        );
        for (let i = 0; i < 4; i++) {
          const Q = 1.57 - q * mix(1.57, 1.9 + i * 0.6, u);
          K.gl(
            'pua',
            D.x + Math.cos(Q) * 52,
            D.foot - 4 + Math.sin(Q) * 42,
            11 * w,
            Q - 1.57,
            'metal',
          );
        }
      }
      K.hit(0.6, 'metal', { star: 46, n: 4, ring: 50, sp: 14, shake: 7 });
      K.size('D', 0.9, 0.6, 1.3);
      K.blink(0.9, 1.3, 3);
    },
  ),
  'solar-blade': ofPieces(
    2.2,
    2396,
    [
      [0.05, 'typeGrass'],
      [1.05, 'cut'],
    ],
    (t, _s, A, _D, z) => {
      K.dk(0.6);
      K.gather('oro', 0.05, 0.7, { R: 120, n: 30 });
      const q = K.env(0.45, 1.25, 0.3, 0.12),
        u = inn(span(t, 0.85, 1.05));
      const Q = mix(-1.57, z > 0 ? 0.1 : Math.PI - 0.1, u);
      if (q > 0) {
        K.ln(
          [
            [A.mx, A.my],
            [A.mx + Math.cos(Q) * 290, A.my + Math.sin(Q) * 210 - 60 * u],
          ],
          17 * q,
          'planta',
        );
        K.ln(
          [
            [A.mx, A.my],
            [A.mx + Math.cos(Q) * 290, A.my + Math.sin(Q) * 210 - 60 * u],
          ],
          8 * q,
          'oro',
        );
      }
      X.big(1.05, 'oro', { R: 160, a: -1.57, open: 2.4 });
      K.cuts('planta', { t0: 1.02, q: 1.4, L: 120, w: 22, c: 10, len: 0.5 });
    },
  ),
  'spicy-extract': ofPieces(
    1.8,
    4102,
    [
      [0.1, 'typeGrass'],
      [1, 'statRiseHigh'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.3);
      K.shots('bayas', 'rojo', { n: 3, t0: 0.15, gap: 0.15, fl: 0.45, r: 14, arc: 50, spr: 30 });
      K.tint('D', 'rojo', 0.6, 0.75, 1.7);
      for (let i = 0; i < 6; i++) {
        const u = (t - 0.85 - i * 0.08) / 0.5;
        if (u > 0 && u < 1) K.F(D.x - z * (20 + 50 * u), D.y - 10 - 40 * u, 13 * (1 - u), u * 0.6);
      }
      X.up(2, 'rojo', 1, 1.7, 'D');
    },
  ),
  'spiky-shield': ofPieces(1.8, 2153, [[0.1, 'typeGrass']], (_t, _s, A, _D, z) => {
    K.dk(0.4);
    K.icon('escudo', 'planta', 0.1, 1.6, { w: 'A', r: 44, dx: z * 34, dy: 0 });
    const q0 = K.env(0.25, 1.55, 0.15, 0.2);
    for (let i = 0; i < 9; i++) {
      const q = (i / 9) * TAU;
      K.gl(
        'pua',
        A.x + z * 34 + Math.cos(q) * 50,
        A.y + Math.sin(q) * 54,
        17 * q0,
        q + 1.57,
        i % 2 ? 'cura' : 'planta',
      );
    }
    K.rings('cura', { t0: 0.4, n: 2 });
  }),
  'strength-sap': ofPieces(
    2,
    2290,
    [
      [0.1, 'typeGrass'],
      [0.15, 'statFallLow'],
      [1.2, 'healing'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.5);
      X.down(2, 'rojo', 0.15, 0.8);
      K.drain('rojo', { n: 16, t0: 0.35, t1: 1, r: 9, arc: 40 });
      K.tint('D', 'oscuro', 0.5, 0.4, 1.4);
      for (let k = 0; k < 3; k++)
        K.ln(
          Array.from({ length: 11 }, (_, i) => [
            D.x + Math.sin(i * 0.9 + k * 2 + t * 5) * 34,
            D.foot - i * 10,
          ]),
          3.4 * K.env(0.2, 1.4),
          'planta',
          1,
          k % 2,
        );
      K.heal(1.2, 1.95);
    },
  ),
  'syrup-bomb': ofPieces(
    1.9,
    4557,
    [
      [0.1, 'typeGrass'],
      [0.68, 'impact'],
      [1.1, 'statFall'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.35);
      K.ball('rojo', 0.25, 0.68, { r: 22, k: 'bola', arc: 56, tail: 4 });
      K.hit(0.68, 'rojo', { R: 105, n: 24, star: 0, ring: 60 });
      for (let i = 0; i < 7; i++) {
        const u = span(t, 0.72 + i * 0.05, 1.5);
        K.ln(
          [
            [D.x + (i - 3) * 13, D.y - 40],
            [D.x + (i - 3) * 13, D.y - 40 + (40 + 40 * rnd(i)) * u],
          ],
          9 * (1 - span(t, 1.5, 1.8)) * (u > 0 ? 1 : 0),
          i % 2 ? 'rojo' : 'rosa',
        );
      }
      X.down(1, 'aural', 1.1, 1.8);
    },
  ),
  trailblaze: ofPieces(
    1.7,
    4283,
    [
      [0.1, 'typeGrass'],
      [0.62, 'blow'],
      [1, 'statRise'],
    ],
    (t, _s, A, D) => {
      K.dk(0.25);
      for (let i = 0; i < 14; i++) {
        const q = i % 2 ? 1 : -1,
          k = i >> 1;
        K.gl(
          'hoja',
          mix(A.x, D.x, k / 6),
          mix(A.foot, D.foot, k / 6) + q * 9 * out(span(t, 0.1 + k * 0.06, 0.35 + k * 0.06)),
          14 * K.env(0.05 + k * 0.04, 1.1),
          q * 1.1,
          'planta',
          1,
          q < 0,
        );
      }
      X.R(0.6, { in: 0.38, arc: 0 });
      K.hit(0.62, 'planta', { star: 48, n: 14 });
      X.up(1, 'aural', 1, 1.65);
    },
  ),
  'trop-kick': ofPieces(
    1.7,
    2608,
    [
      [0.1, 'typeGrass'],
      [0.62, 'punch'],
      [0.95, 'statFall'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.25);
      X.R(0.6, { arc: 50 });
      K.strike('pie', 'planta', 0.4, 0.62, { r: 30, dist: 100 });
      K.hit(0.62, 'oro', { star: 56, n: 10, ring: 70, shake: 6 });
      K.shots('flor', 'rosa', {
        w: 'D',
        to: [D.x, D.foot - 10],
        n: 8,
        t0: 0.63,
        gap: 0.01,
        fl: 0.6,
        spr: 180,
        arc: 70,
        r: 10,
        spin: 4,
        pop: 0,
      });
      X.down(1, 'rojo', 0.95, 1.6);
    },
  ),
  'frenzy-plant:2': resting('planta'),
  'snap-trap:n': holding(
    [
      [0.03, 'typeGrass'],
      [0.35, 'damage'],
    ],
    (_t, _s, _A, D) => {
      const w = K.env(0.02, 1);
      for (const q of [-1, 1]) {
        K.ln(X.arc(D.x, D.foot - 4, 56, 1.57 - q * 1.57, 1.57 - q * 4.2, 0.8), 8 * w, 'metal');
        for (let i = 0; i < 4; i++) {
          const Q = 1.57 - q * (1.9 + i * 0.6);
          K.gl(
            'pua',
            D.x + Math.cos(Q) * 52,
            D.foot - 4 + Math.sin(Q) * 42,
            11 * w,
            Q - 1.57,
            'metal',
          );
        }
      }
      K.size('D', 0.9, 0.3, 0.75);
    },
  ),
  'solar-blade:1': charging(
    'oro',
    1.5,
    [
      [0.03, 'typeGrass'],
      [0.15, 'charge'],
    ],
    sunbeams,
  ),
  'solar-blade:wait': charged('oro', sunbeams),
  'syrup-bomb:n': part(
    1.1,
    [
      [0.03, 'typeGrass'],
      [0.35, 'damage'],
      [0.4, 'statFall'],
    ],
    (t, _s, _A, D) => {
      for (let i = 0; i < 7; i++)
        K.ln(
          [
            [D.x + (i - 3) * 13, D.y - 40],
            [D.x + (i - 3) * 13, D.y - 40 + (40 + 40 * rnd(i)) * span(t, 0, 0.7)],
          ],
          9 * K.env(0.01, 1),
          i % 2 ? 'rojo' : 'rosa',
        );
      X.down(1, 'aural', 0.4, 1.05);
    },
  ),
};
MOVES['solar-blade:2'] = unleashed(MOVES['solar-blade'], 0.68, [
  [0.05, 'typeGrass'],
  [1.05, 'cut'],
]);

export default MOVES;
