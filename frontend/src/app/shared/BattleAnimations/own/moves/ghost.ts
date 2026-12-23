import { OwnMove } from '../frame';
import { inn, mix, out, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';

type Point = [x: number, y: number];

export default {
  astonish: ofPieces(
    1.4,
    248,
    [
      [0.1, 'typeGhost'],
      [0.48, 'blow'],
    ],
    (_t, s) => {
      K.dk(0.6, 1.2);
      s.a.op = 1 - 0.85 * K.env(0.08, 0.45, 0.15, 0.08);
      K.run(0.1, 0.4, 0.95, 1.25, { gap: 50, arc: 0 });
      K.size('A', 1.35, 0.45, 0.85);
      K.icon('aviso', 'sombra', 0.48, 1.05, { r: 18, dy: -62, mode: 'shake' });
      K.flash(0.46, 0.3);
      K.hit(0.48, 'sombra', { n: 6, star: 40, ring: 50, push: 14 });
    },
  ),
  'confuse-ray': ofPieces(1.9, 478, [[0.1, 'typeGhost']], (t, _s, A, D, z) => {
    K.dk(0.7);
    const u = soft(span(t, 0.3, 0.85)),
      q = t * 5,
      X = mix(A.mx, D.x + Math.cos(q) * 54 * span(t, 0.8, 1), u),
      Y = mix(A.my, D.y + Math.sin(q) * 30 * span(t, 0.8, 1), u) - Math.sin(u * Math.PI) * 30,
      e = K.env(0.08, 1.7, 0.25, 0.3);
    for (let i = 5; i >= 0; i--) K.F(X - i * 5 * z, Y - i * 2, (15 - i * 2) * e, i / 7, 'oro');
    K.gl('brillo', X, Y, 26 * e * (0.8 + 0.2 * Math.sin(t * 20)), t * 2, 'rosa', 0.8);
    K.lz([X, Y], 'oro', 110, e);
    K.orbit('espiral', 'rosa', { w: 'D', n: 3, R: 44, dy: -48, r: 9, t0: 1.1, t1: 1.85 });
    K.lean(1, 1.4, 0.25, 'D');
    K.lean(1.4, 1.85, -0.25, 'D');
  }),
  curse: ofPieces(
    2.2,
    429,
    [
      [0.1, 'typeGhost'],
      [0.55, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.85);
      K.wash('sombra', 0.24, 0.1, 2.1);
      const n = inn(span(t, 0.2, 0.55));
      K.gl('aguja', A.x, mix(-20, A.y - 18, n), 40 * K.env(0.1, 1), Math.PI, 'metal');
      K.hit(0.55, 'rojo', { w: 'A', n: 0, star: 26, ring: 40, shake: 3 });
      K.drain('sombra', { from: 'A', to: 'D', n: 14, t0: 0.65, t1: 0.95, r: 11, arc: 50 });
      K.icon('calavera', 'sombra', 1.1, 2.05, { r: 28, dy: -14, mode: 'beat' });
      K.flames(D.x, D.foot, 100, 110, 22, 12, K.env(1.05, 2.1), 9, 'sombra', 1);
      K.tint('D', 'sombra', 0.7, 1.05, 2.05, 1);
    },
  ),
  'destiny-bond': ofPieces(2.1, 783, [[0.1, 'typeGhost']], (t, _s, A, D) => {
    K.dk(0.8);
    const u = out(span(t, 0.2, 0.75)),
      e = 1 - span(t, 1.8, 2.05);
    for (let i = 0; i < 11; i++) {
      const w = i / 10;
      if (w <= u)
        K.gl(
          'eslabon',
          mix(A.x, D.x, w),
          mix(A.y, D.y, w) + Math.sin(w * Math.PI) * 34 + Math.sin(t * 6 + i) * 3,
          14 * e,
          Math.atan2(D.y - A.y, D.x - A.x) + (0.5 - w) * 0.7,
          i % 2 ? 'veneno' : 'sombra',
        );
    }
    for (const w of ['A', 'D'] as const) {
      K.tint(w, 'sombra', 0.6, 0.7, 1.95);
      K.icon('calavera', 'veneno', 0.9, 1.95, { w, r: 14, dy: -72 });
    }
    K.flames(A.x, A.foot, 110, 90, 18, 11, K.env(0.3, 1.9), 3, 'sombra', 1);
  }),
  hex: ofPieces(
    1.9,
    641,
    [
      [0.1, 'typeGhost'],
      [1, 'impact'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.8);
      for (let i = 0; i < 6; i++) {
        const q = (i / 6) * TAU + t * 1.6,
          u = span(t, 0.12 + i * 0.06, 0.3 + i * 0.06),
          c = inn(span(t, 0.8, 1)),
          R = 86 * (1 - c);
        if (c < 1) {
          K.gl(
            'ojo',
            D.x + Math.cos(q) * R,
            D.y + Math.sin(q) * R * 0.66,
            15 * u,
            0,
            i % 2 ? 'veneno' : 'sombra',
          );
          K.F(D.x + Math.cos(q) * R, D.y + Math.sin(q) * R * 0.66 - 15, 9 * u, 0.5, 'sombra');
        }
      }
      K.ln(
        Array.from({ length: 7 }, (_, k) => [
          D.x + Math.cos((k * TAU) / 3 + 0.5) * 80,
          D.y + Math.sin((k * TAU) / 3 + 0.5) * 56,
        ]),
        3,
        'veneno',
        K.env(0.4, 1.05),
        1,
      );
      K.hit(1, 'sombra', { R: 120, n: 30, size: 14, star: 60, ring: 100, shake: 8, flash: 0.3 });
    },
  ),
  lick: ofPieces(
    1.5,
    809,
    [
      [0.1, 'typeGhost'],
      [0.5, 'typeWater'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.2);
      K.run(0.08, 0.32, 1, 1.3, { gap: 84 });
      const u = out(span(t, 0.34, 0.5)) * (1 - span(t, 0.85, 1)),
        P: Point[] = [],
        [x, y] = K.pos('A');
      if (u > 0) {
        for (let i = 0; i <= 12; i++) {
          const w = (i / 12) * u;
          P.push([
            mix(x + z * 30, D.x + z * 14, w),
            mix(y, D.y + 34 - 74 * span(t, 0.5, 0.85), w) + Math.sin(w * 3) * 10,
          ]);
        }
        K.ln(P, 13, 'hada');
      }
      K.rain('gota', 'agua', { n: 7, t0: 0.6, t1: 0.95, r: 5, h: 10, W: 70, slant: 0 });
      K.sway(0.55, 1.2, 3.5, 60, 'D');
      K.tint('D', 'aural', 0.35, 0.7, 1.4);
    },
  ),
  'night-shade': ofPieces(
    1.9,
    1163,
    [
      [0.35, 'typeGhost'],
      [1.05, 'impact'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.9);
      const e = K.env(0.15, 1.5, 0.4, 0.25);
      for (let i = 0; i < 26; i++) {
        const q = (i / 26) * TAU,
          w = 1 + 0.16 * Math.sin(i * 3 + t * 9);
        K.F(
          D.x + Math.cos(q) * 78 * w * e,
          D.y - 8 + Math.sin(q) * 66 * w * e,
          20 * e,
          0.4,
          'oscuro',
          1,
        );
      }
      K.gl('ojo', D.x - 34, D.y - 62, 18 * e, 0.25, 'rojo');
      K.gl('ojo', D.x + 34, D.y - 62, 18 * e, -0.25, 'rojo');
      K.beam('oscuro', 0.35, 1.05, { w: 10, tw: 10 });
      K.tint('D', 'oscuro', 0.8, 0.5, 1.6, 0);
      K.hit(1.05, 'sombra', { R: 90, n: 16, star: 0, ring: 80, c: 'rojo' });
    },
  ),
  'rage-fist': ofPieces(
    1.9,
    1238,
    [
      [0.05, 'typeGhost'],
      [0.62, 'punch'],
      [0.8, 'punch'],
      [0.98, 'heavyBlow'],
    ],
    () => {
      K.dk(0.7);
      K.aura('sombra', { t0: 0.05, t1: 0.6, n: 34, size: 14 });
      K.tint('A', 'rojo', 0.5, 0.05, 0.7);
      K.run(0.32, 0.52, 1.35, 1.7, { gap: 78, e: inn });
      [0.62, 0.8, 0.98].forEach((T, i) => {
        K.strike('puno', i === 2 ? 'rojo' : 'sombra', T - 0.14, T, {
          r: 22 + i * 9,
          dist: 80,
          dy: [-16, 16, 0][i],
          hold: 0.07,
        });
        K.hit(T, i === 2 ? 'rojo' : 'sombra', {
          n: 6 + i * 8,
          R: 70 + i * 26,
          star: 34 + i * 16,
          ring: 40 + i * 26,
          shake: 4 + i * 3,
        });
      });
    },
  ),
  'shadow-ball': ofPieces(
    1.9,
    1437,
    [
      [0.05, 'typeGhost'],
      [0.95, 'explosion'],
    ],
    () => {
      K.dk(0.7);
      K.gather('sombra', 0.05, 0.55, { w: 'M', R: 70, n: 24 });
      const c = K.ball('sombra', 0.58, 0.95, { r: 26, grow: 0.5, e: inn, tail: 9 });
      K.crackle(0.2, 0.95, { w: c, R: 28, n: 4, p: 'veneno', s: 1.4 });
      K.hit(0.95, 'sombra', {
        len: 0.5,
        R: 130,
        n: 36,
        size: 17,
        star: 56,
        ring: 110,
        shake: 8,
        flash: 0.3,
      });
    },
  ),
  'shadow-punch': ofPieces(
    1.6,
    1605,
    [
      [0.1, 'typeGhost'],
      [0.7, 'punch'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.65);
      const u = soft(span(t, 0.12, 0.55));
      if (t < 0.72)
        for (let i = 0; i < 9; i++) {
          const w = Math.max(0, u - i * 0.05);
          K.pf(
            mix(A.x + z * 30, D.x - z * 6, w),
            mix(A.foot - 6, D.foot - 4, w),
            15 - i,
            u ? 1 - i * 0.1 : 0,
            'oscuro',
            1,
          );
        }
      K.strike('puno', 'sombra', 0.55, 0.7, {
        r: 30,
        q: Math.PI / 2,
        dist: 80,
        face: -1.57 * z,
        hold: 0.22,
      });
      K.hit(0.7, 'sombra', { a: -1.57, open: 2, R: 110, n: 24, star: 50, ring: 70, shake: 6 });
    },
  ),
  spite: ofPieces(1.8, 1525, [[0.1, 'typeGhost']], (t, _s, A, D) => {
    K.dk(0.7);
    for (let k = 0; k < 3; k++) {
      const u = soft(span(t, 0.1 + k * 0.1, 0.75 + k * 0.1));
      for (let i = 0; i < 7; i++) {
        const w = Math.max(0, u - i * 0.035);
        if (u > 0 && u < 1)
          K.F(
            mix(A.x, D.x, w),
            mix(A.y, D.y, w) + Math.sin(w * 11 + k * 2) * 26,
            11 - i,
            i / 8,
            'sombra',
          );
      }
    }
    K.icon('ojo', 'rojo', 0.7, 1.35, { r: 20, dy: -10 });
    K.drain('aural', {
      k: 'bola',
      from: 'D',
      to: [D.x, D.y - 120],
      n: 7,
      t0: 0.85,
      t1: 1.2,
      r: 6,
      arc: 14,
    });
    K.tint('D', 'sombra', 0.55, 0.75, 1.65);
  }),
} as Record<string, OwnMove>;
