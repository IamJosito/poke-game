import { OwnMove } from '../frame';
import { cl, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';

const MOVES: Record<string, OwnMove> = {
  'baneful-bunker': ofPieces(1.8, 708, [[0.1, 'typePoison']], (t, _s, A) => {
    K.dk(0.45);
    const q = K.env(0.1, 1.6, 0.25, 0.25);
    for (let i = 0; i < 11; i++) {
      const w = Math.PI + (i / 10) * Math.PI;
      K.gl(
        'pua',
        A.x + Math.cos(w) * 66,
        A.foot - 6 + Math.sin(w) * 108,
        19 * out(span(t, 0.1 + i * 0.03, 0.35 + i * 0.03)) * (1 - span(t, 1.45, 1.65)),
        w + 1.57,
        'veneno',
      );
    }
    K.ln(X.arc(A.x, A.foot - 6, 58, Math.PI, TAU, 1.7), 9 * q, 'lodo');
    K.lz('A', 'veneno', 130, q);
    K.rise('burbuja', 'veneno', { n: 9 });
  }),
  'barb-barrage': ofPieces(
    1.9,
    1468,
    [
      [0.1, 'typePoison'],
      [0.44, 'volley'],
      [0.56, 'volley'],
      [1.05, 'impact'],
    ],
    () => {
      K.dk(0.4);
      K.shots('aguja', 'veneno', {
        n: 22,
        t0: 0.1,
        gap: 0.04,
        fl: 0.34,
        r: 13,
        spr: 100,
        arc: 30,
        pop: 0.5,
      });
      K.hit(1.05, 'veneno', { R: 95, n: 16, ring: 80 });
      K.rise('burbuja', 'veneno', { w: 'D', t0: 0.9, n: 9 });
    },
  ),
  'corrosive-gas': ofPieces(2, 1225, [[0.1, 'typePoison']], (t, _s, _A, D) => {
    K.dk(0.35);
    K.clouds('acido', { from: 'M', t0: 0.1, t1: 1.9, n: 18, W: 190, H: 90, r: 18 });
    K.icon('bayas', 'rojo', 0.5, 1.3, { r: 17, dy: -20 });
    for (let i = 0; i < 6; i++)
      K.gl(
        'burbuja',
        D.x + (i - 2.5) * 12,
        D.y - 20 - span(t, 0.8, 1.4) * 50 * rnd(i),
        7 * K.env(0.75, 1.5),
        0,
        'acido',
      );
  }),
  'dire-claw': ofPieces(
    1.7,
    1238,
    [
      [0.1, 'typePoison'],
      [0.5, 'cut'],
      [0.66, 'cut'],
    ],
    () => {
      K.dk(0.5);
      X.R(0.52);
      K.cuts('veneno', { t0: 0.5, n: 3, gap: 0.03, q: 0.8, sep: 26, L: 78, w: 20 });
      K.cuts('acido', { t0: 0.66, n: 2, gap: 0.03, q: 2.2, sep: 26, L: 60, w: 13 });
      K.hit(0.6, 'veneno', { R: 95, n: 14, ring: 80 });
      K.icon('duda', 'elec', 0.95, 1.6, { r: 14, dy: -60 });
    },
  ),
  'malignant-chain': ofPieces(
    2.1,
    1972,
    [
      [0.1, 'typePoison'],
      [0.95, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.7);
      const u = out(span(t, 0.2, 0.6)),
        w = 1 - span(t, 1.6, 1.95);
      for (let i = 0; i < 12; i++) {
        const f = (i / 11) * u;
        K.gl(
          'eslabon',
          mix(A.mx, D.x, f),
          mix(A.my, D.y, f) + Math.sin(f * 7 + t * 6) * 10,
          12 * w,
          K.ang(),
          i % 2 ? 'veneno' : 'oscuro',
        );
      }
      if (t > 0.6)
        for (let i = 0; i < 10; i++) {
          const q = (i / 10) * TAU + t * 3;
          K.gl(
            'eslabon',
            D.x + Math.cos(q) * 54,
            D.y + Math.sin(q) * 22,
            12 * w * out(span(t, 0.6, 0.8)),
            q,
            'veneno',
            1,
            Math.sin(q) < 0,
          );
        }
      K.hit(0.95, 'veneno', { R: 120, n: 26, star: 60, ring: 100, flash: 0.4 });
      K.tint('D', 'veneno', 0.7, 0.95, 2);
    },
  ),
  'mortal-spin': ofPieces(
    1.7,
    1574,
    [
      [0.1, 'typePoison'],
      [0.5, 'blow'],
      [0.72, 'blow'],
      [0.94, 'blow'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.35);
      X.R(0.45, { stay: 0.65 });
      s.a.rot = z * TAU * 4 * soft(span(t, 0.15, 1.15));
      const [x, q] = K.pos('A');
      for (let i = 0; i < 20; i++) {
        const w = (i / 20) * TAU + t * 20;
        K.F(
          x + Math.cos(w) * 58,
          q + Math.sin(w) * 20,
          9 * K.env(0.2, 1.15),
          0.3,
          i % 2 ? 'veneno' : 'acido',
          Math.sin(w) < 0 ? 1 : 0,
        );
      }
      for (const T of [0.5, 0.72, 0.94]) K.hit(T, 'veneno', { star: 30, n: 5, ring: 44, push: 7 });
      K.tint('D', 'veneno', 0.5, 0.95, 1.6);
    },
  ),
  'noxious-torque': ofPieces(
    1.9,
    1804,
    [
      [0.05, 'typePoison'],
      [0.78, 'heavyBlow'],
    ],
    (t, _s, A, _D, z) => {
      K.dk(0.45);
      K.sway(0.05, 0.4, 3, 60);
      K.clouds('veneno', {
        w: [A.x - z * 60, A.foot - 10],
        t0: 0.05,
        t1: 1.1,
        n: 10,
        H: 18,
        W: 90,
        r: 14,
      });
      X.R(0.76, { in: 0.28, arc: 0 });
      if (t < 1.2)
        for (const q of [-1, 1])
          K.gl(
            'cadena',
            K.pos('A')[0] + q * 30,
            K.foot('A')[1] - 8,
            15 * K.env(0.05, 1.2),
            t * 26 * z,
            'veneno',
          );
      K.hit(0.78, 'veneno', { R: 125, n: 24, star: 60, ring: 90, shake: 9 });
      K.clouds('veneno', { t0: 0.85, t1: 1.8, n: 8, r: 14 });
    },
  ),
  'poison-tail': ofPieces(
    1.7,
    341,
    [
      [0.1, 'typePoison'],
      [0.64, 'blow'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.35);
      X.R(0.5, { stay: 0.5 });
      K.spin(0.42, 0.74, 1);
      const q = span(t, 0.46, 0.66);
      for (let i = 0; i < 24; i++) {
        const w = i / 23,
          Q = 2.6 - w * 4.2,
          G = cl((t - 0.46 - w * 0.2) / 0.4);
        if (w <= q && G < 1)
          K.F(
            D.x - z * 20 + z * Math.cos(Q) * 76,
            D.y + 12 + Math.sin(Q) * 52,
            (6 + 11 * Math.sin(Math.PI * w)) * (1 - G),
            G,
            'veneno',
          );
      }
      K.gl('aguja', D.x, D.y - 30, 16 * K.env(0.6, 0.9), 2, 'veneno');
      K.hit(0.64, 'veneno', { R: 90, n: 16 });
      K.rise('burbuja', 'veneno', { w: 'D', t0: 0.8, n: 7 });
    },
  ),
  purify: ofPieces(
    1.9,
    734,
    [
      [0.1, 'typePoison'],
      [1.1, 'healing'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.25);
      K.drain('veneno', { from: 'D', to: [D.x, D.y - 120], n: 12, t0: 0.2, t1: 0.7, r: 8, arc: 0 });
      K.rings('cura', { w: 'D', t0: 0.4, n: 3 });
      K.tint('D', 'luz', 0.5, 0.5, 1.1, 4);
      K.drain('cura', { k: 'brillo', n: 7, t0: 0.85, t1: 1.1, r: 9 });
      K.heal(1.1, 1.85);
    },
  ),
  'shell-side-arm': ofPieces(
    1.9,
    1119,
    [
      [0.1, 'typePoison'],
      [0.84, 'impact'],
    ],
    (_t, _s, A, _D, z) => {
      K.dk(0.45);
      const q = K.env(0.05, 1.2);
      K.gl('escudo', A.mx, A.my, 26 * q, z * 1.57, 'rosa');
      K.gather('veneno', 0.1, 0.5, { w: 'M', R: 60 });
      for (const i of [-1, 0, 1])
        K.shots('bola', i ? 'veneno' : 'rosa', {
          n: 4,
          t0: 0.5 + (i + 1) * 0.04,
          gap: 0.09,
          fl: 0.3,
          r: 12,
          spr: 40,
          arc: i * 30,
        });
      K.hit(0.84, 'veneno', { R: 105, n: 22, star: 40, ring: 80, flash: 0.25 });
    },
  ),
  'toxic-thread': ofPieces(
    1.7,
    783,
    [
      [0.1, 'typePoison'],
      [0.95, 'statFall'],
    ],
    (t, _s, A, D) => {
      K.dk(0.3);
      for (let k = 0; k < 4; k++) {
        const u = span(t, 0.15 + k * 0.06, 0.6 + k * 0.06);
        if (u > 0 && t < 1.5)
          K.ln(
            Array.from({ length: 14 }, (_, i) => {
              const w = (i / 13) * u;
              return [
                mix(A.mx, D.x, w),
                mix(A.my, D.y + (k - 1.5) * 22, w) + Math.sin(w * 12 + k + t * 8) * 7,
              ];
            }),
            2.6 * (1 - span(t, 1.2, 1.5)),
            k % 2 ? 'veneno' : 'luz',
          );
      }
      K.tint('D', 'veneno', 0.5, 0.7, 1.6);
      X.down(1, 'aural', 0.95, 1.6);
      K.rise('burbuja', 'veneno', { w: 'D', t0: 0.7, n: 7 });
    },
  ),
  'venom-drench': ofPieces(
    1.9,
    509,
    [
      [0.1, 'typePoison'],
      [1.05, 'statFallLow'],
    ],
    () => {
      K.dk(0.4);
      K.jet('veneno', { t0: 0.15, t1: 0.9, r0: 6, r1: 20, spr: 100, arc: 90, n: 50 });
      K.rain('gota', 'acido', { t0: 0.6, t1: 1.3, n: 18, r: 8 });
      K.tint('D', 'veneno', 0.6, 0.8, 1.8);
      X.down(3, 'veneno', 1.05, 1.82);
    },
  ),
};

export default MOVES;
