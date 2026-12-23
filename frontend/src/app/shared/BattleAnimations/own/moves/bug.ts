import { Draw, OwnMove } from '../frame';
import { inn, mix, out, span } from '../maths';
import { K, ofPieces } from '../pieces';

/** Fury Cutter grows the first three times it hits in a row */
const cutter =
  (n: number): Draw =>
  (t) => {
    K.dk(0.15 + n * 0.1);
    K.run(0.08, 0.3, 0.85, 1.15);
    for (let i = 0; i < n; i++)
      K.cuts('bicho', {
        t0: 0.36 + i * 0.08,
        q: i % 2 ? 2.3 : 0.8,
        L: 40 + n * 14,
        w: 8 + n * 5,
        c: 8,
      });
    K.hit(0.4 + (n - 1) * 0.08, 'bicho', {
      n: n * 5,
      star: 18 + n * 14,
      ring: n > 1 ? 40 + n * 16 : 0,
      sp: 8 + n * 7,
      push: 5 + n * 3,
      shake: 1 + n * 2,
    });
  };

export default {
  'bug-bite': ofPieces(
    1.5,
    248,
    [
      [0.1, 'typeBug'],
      [0.44, 'bite'],
      [0.78, 'bite'],
    ],
    () => {
      K.dk(0.3);
      K.run(0.08, 0.32, 1.05, 1.35, { gap: 80 });
      K.jaws('bicho', 0.16, 0.44, { r: 28 });
      K.hit(0.44, 'bicho', { R: 50, n: 6, star: 30, ring: 40 });
      K.jaws('bicho', 0.62, 0.78, { r: 28 });
      K.hit(0.78, 'bicho', { R: 60, n: 8, star: 36, ring: 46 });
      K.drain('rojo', { k: 'bayas', n: 1, t0: 0.85, t1: 0.9, r: 10 });
    },
  ),
  'bug-buzz': ofPieces(
    2,
    385,
    [
      [0.1, 'typeBug'],
      [0.75, 'impact'],
    ],
    (t, s, A, D) => {
      K.dk(0.45);
      K.sway(0.05, 1.3, 2.5, 90);
      for (const k of [-1, 1])
        K.gl(
          'ala',
          A.x + k * 44,
          A.y - 14,
          30 * K.env(0.05, 1.5) * (0.85 + 0.15 * Math.sin(t * 90)),
          k * (0.2 + 0.3 * Math.sin(t * 70)),
          'bicho',
          0.7,
          1,
          k,
        );
      for (let i = 0; i < 9; i++) {
        const a = (t - 0.2 - i * 0.11) / 0.5;
        if (a > 0 && a < 1)
          s.front.ring.push([
            mix(A.x, D.x, a),
            mix(A.y, D.y, a),
            mix(20, 66, a),
            1,
            0.8 - a * 0.4,
            i % 2 ? 'bicho' : 'rojo',
          ]);
      }
      s.wobble = 2.4 * K.env(0.4, 1.5);
      K.hit(0.75, 'bicho', { R: 90, n: 12, star: 0, ring: 100 });
      K.blink(0.7, 1.6, 8);
    },
  ),
  'fell-stinger': ofPieces(
    1.7,
    646,
    [
      [0.1, 'typeBug'],
      [0.56, 'sting'],
    ],
    () => {
      K.dk(0.55);
      K.run(0.2, 0.52, 1.05, 1.4, { e: inn, back: 14, gap: 66, arc: 20 });
      K.strike('aguja', 'bicho', 0.38, 0.56, {
        r: 40,
        dist: 110,
        hold: 0.24,
        face: K.pos('D')[0] > K.pos('A')[0] ? 1.57 : -1.57,
      });
      K.hit(0.56, 'bicho', { R: 100, n: 18, star: 60, ring: 70, flash: 0.3, shake: 7 });
      [0, 1, 2].forEach((i) =>
        K.icon('flecha', 'rojo', 1.1 + i * 0.08, 1.65, {
          w: 'A',
          dx: (i - 1) * 22,
          dy: -80,
          r: 11,
        }),
      );
    },
  ),
  'fury-cutter': ofPieces(
    1.6,
    752,
    [
      [0.1, 'typeBug'],
      [0.44, 'cut'],
      [0.56, 'cut'],
      [0.74, 'cut'],
      [0.98, 'cut'],
    ],
    () => {
      K.dk(0.3);
      K.run(0.08, 0.3, 1.1, 1.45);
      [0.38, 0.56, 0.74, 0.92].forEach((T, i) => {
        K.cuts('bicho', { t0: T, q: i % 2 ? 2.3 : 0.8, L: 40 + i * 13, w: 9 + i * 4, c: 8 });
        K.hit(T + 0.06, 'bicho', {
          n: i * 3,
          star: 18 + i * 10,
          ring: 0,
          sp: 6 + i * 4,
          push: 4 + i * 2,
          shake: 2 + i,
        });
      });
    },
  ),
  'leech-life': ofPieces(
    2,
    858,
    [
      [0.1, 'typeBug'],
      [0.5, 'bite'],
      [1.3, 'healing'],
    ],
    () => {
      K.dk(0.55);
      K.run(0.1, 0.36, 1.4, 1.75, { gap: 66 });
      K.jaws('rojo', 0.2, 0.5, { r: 30 });
      K.hit(0.5, 'rojo', { R: 60, n: 10, star: 40, ring: 50 });
      K.tint('D', 'rojo', 0.45, 0.55, 1.4);
      K.drain('rojo', { n: 20, t0: 0.6, t1: 1.2, r: 9, arc: 30 });
      K.size('A', 1.08, 0.9, 1.7);
      K.heal(1.3, 1.95);
    },
  ),
  megahorn: ofPieces(
    2,
    933,
    [
      [0.05, 'typeBug'],
      [0.84, 'sting'],
    ],
    () => {
      K.dk(0.6);
      K.gather('bicho', 0.05, 0.45, { R: 110, n: 24 });
      K.aura('bicho', { t0: 0.1, t1: 0.85, size: 16, n: 36 });
      K.run(0.55, 0.82, 1.3, 1.65, { e: inn, back: 18, gap: 60, arc: 0 });
      K.strike('cuerno', 'bicho', 0.62, 0.84, { r: 52, dist: 130, hold: 0.26 });
      K.hit(0.84, 'bicho', {
        len: 0.5,
        R: 150,
        n: 40,
        size: 17,
        star: 80,
        ring: 130,
        shake: 11,
        flash: 0.55,
        push: 24,
        open: 2.6,
      });
    },
  ),
  'pin-missile': ofPieces(
    1.8,
    1163,
    [
      [0.1, 'typeBug'],
      [0.46, 'volley'],
      [0.64, 'volley'],
      [0.82, 'volley'],
    ],
    () => {
      K.dk(0.3);
      K.shots('aguja', 'bicho', {
        n: 10,
        t0: 0.14,
        gap: 0.09,
        fl: 0.32,
        arc: 80,
        r: 15,
        spr: 60,
        tail: 4,
        pop: 1.1,
      });
    },
  ),
  'quiver-dance': ofPieces(2, 1331, [[0.1, 'typeBug']], (t, _s, A) => {
    K.dk(0.4);
    K.sway(0.1, 1.5, 16, 7);
    K.hop(0.2, 0.6, 14);
    K.hop(0.7, 1.1, 14);
    for (const k of [-1, 1])
      for (const [y, r, q] of [
        [-26, 40, -0.2],
        [20, 28, 0.7],
      ])
        K.gl(
          'ala',
          K.pos('A')[0] + k * 46,
          A.y + y,
          r * K.env(0.1, 1.8),
          k * (q + 0.4 * Math.sin(t * 14)),
          y < 0 ? 'rosa' : 'hada',
          0.9,
          1,
          k,
        );
    K.rain('brillo', 'rosa', {
      w: 'A',
      n: 30,
      t0: 0.2,
      t1: 1.3,
      r: 5,
      fl: 0.7,
      W: 170,
      slant: 0,
      pop: 0,
      h: 80,
    });
    [-1, 0, 1].forEach((k) =>
      K.icon('flecha', 'rosa', 1.3, 1.95, { w: 'A', dx: k * 24, dy: -86, r: 11 }),
    );
  }),
  'rage-powder': ofPieces(1.8, 1437, [[0.1, 'typeBug']], () => {
    K.dk(0.3);
    K.clouds('rojo', { w: 'A', t0: 0.1, t1: 1.7, n: 14, W: 160, H: 80, r: 14 });
    K.rise('bola', 'rojo', { n: 30, W: 150, r: 4, t0: 0.2 });
    K.icon('aviso', 'rojo', 0.7, 1.6, { w: 'A', r: 19, dy: -86, mode: 'shake' });
    K.rings('rojo', { t0: 0.7, n: 3, R1: 130 });
  }),
  'string-shot': ofPieces(1.8, 1574, [[0.1, 'typeBug']], (t, _s, A, D) => {
    K.dk(0.15);
    for (let k = 0; k < 4; k++) {
      const u = out(span(t, 0.1 + k * 0.06, 0.45 + k * 0.06)),
        e = 1 - span(t, 0.75, 1);
      if (u && e > 0)
        K.ln(
          Array.from({ length: 15 }, (_, i) => {
            const w = (i / 14) * u;
            return [
              mix(A.mx, D.x, w),
              mix(A.my, D.y + (k - 1.5) * 18, w) + Math.sin(w * 16 + k + t * 9) * 6 * (1 - w),
            ];
          }),
          2.4,
          'luz',
          e,
        );
    }
    for (let i = 0; i < 9; i++) {
      const u = span(t, 0.45 + i * 0.05, 0.62 + i * 0.05),
        e = 1 - span(t, 1.55, 1.78);
      if (u && e > 0) {
        const y = D.foot - 10 - i * 11,
          w = 50 * u * (0.7 + 0.3 * Math.sin(i));
        K.ln(
          [
            [D.x - w, y + 6],
            [D.x, y + 10],
            [D.x + w, y - 5],
          ],
          2.6 * e,
          'luz',
        );
      }
    }
    K.size('D', 0.94, 0.7, 1.7);
    K.icon('flecha', 'bicho', 1.15, 1.75, { q: Math.PI, r: 13, dy: -58 });
  }),
  'x-scissor': ofPieces(
    1.6,
    1649,
    [
      [0.1, 'typeBug'],
      [0.44, 'cut'],
    ],
    () => {
      K.dk(0.45);
      K.run(0.1, 0.38, 1, 1.35, { arc: 24 });
      K.cuts('bicho', { t0: 0.44, n: 2, gap: 0, q: 0.8, dq: 1.55, L: 88, w: 24, c: 0, len: 0.5 });
      K.cuts('luz', { t0: 0.5, n: 2, gap: 0, q: 0.8, dq: 1.55, L: 70, w: 7, c: 0, len: 0.4 });
      K.hit(0.52, 'bicho', { R: 100, n: 18, star: 0, ring: 90, flash: 0.4, shake: 7 });
    },
  ),
  'fury-cutter:1': ofPieces(
    1.25,
    6431,
    [
      [0.1, 'typeBug'],
      [0.4, 'cut'],
    ],
    cutter(1),
  ),
  'fury-cutter:2': ofPieces(
    1.25,
    6568,
    [
      [0.1, 'typeBug'],
      [0.36, 'cut'],
      [0.48, 'cut'],
    ],
    cutter(2),
  ),
  'fury-cutter:3': ofPieces(
    1.25,
    6705,
    [
      [0.1, 'typeBug'],
      [0.36, 'cut'],
      [0.56, 'cut'],
    ],
    cutter(3),
  ),
} as Record<string, OwnMove>;
