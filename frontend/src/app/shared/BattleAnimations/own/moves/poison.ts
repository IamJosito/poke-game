import { OwnMove } from '../frame';
import { cl, inn, mix, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';

type Point = [x: number, y: number];

/** A skull over the one that is poisoned */
const skull = (t0: number, t1: number, o: object = {}): void =>
  K.icon('calavera', 'veneno', t0, t1, { r: 15, dy: -58, ...o });

const MOVES: Record<string, OwnMove> = {
  acid: ofPieces(
    1.5,
    124,
    [
      [0.1, 'typePoison'],
      [0.52, 'volley'],
      [0.66, 'volley'],
      [0.8, 'volley'],
    ],
    () => {
      K.dk(0.25);
      K.shots('gota', 'acido', {
        n: 7,
        t0: 0.12,
        gap: 0.07,
        fl: 0.4,
        arc: 60,
        r: 9,
        spr: 60,
        pop: 0.8,
      });
      K.tint('D', 'acido', 0.4, 0.55, 1.4);
      K.rise('burbuja', 'acido', { w: 'D', n: 9, t0: 0.6, r: 5, W: 90, h: 50 });
    },
  ),
  'acid-armor': ofPieces(1.9, 447, [[0.1, 'typePoison']], (t, s, A) => {
    K.dk(0.35);
    const e = K.env(0.15, 1.7, 0.4, 0.3);
    s.a.op = 1 - 0.55 * e;
    s.a.s = 1 - 0.1 * e;
    s.a.y += Math.sin(t * 7) * 3 * e;
    K.tint('A', 'acido', 0.7, 0.1, 1.75);
    for (let i = 0; i < 24; i++) {
      const q = (i / 24) * TAU,
        w = Math.sin(q * 3 + t * 7) * 7;
      K.F(
        A.x + Math.cos(q) * (58 + w),
        A.y + 8 + Math.sin(q) * (56 + w),
        12 * e,
        0.1,
        'acido',
        i % 2,
      );
    }
    K.rings('acido', { t0: 0.8, n: 2 });
  }),
  'acid-spray': ofPieces(
    1.7,
    584,
    [
      [0.1, 'typePoison'],
      [0.62, 'impact'],
    ],
    () => {
      K.dk(0.35);
      K.ball('acido', 0.2, 0.62, { r: 19, arc: 50, tail: 6, k: 'burbuja' });
      K.hit(0.62, 'acido', { R: 110, n: 34, star: 0, ring: 80, size: 10 });
      K.shots('gota', 'acido', {
        w: 'D',
        n: 14,
        t0: 0.63,
        gap: 0.008,
        fl: 0.5,
        spr: 170,
        arc: 60,
        r: 7,
        pop: 0,
      });
      K.tint('D', 'acido', 0.55, 0.65, 1.6);
      K.icon('flecha', 'veneno', 1, 1.65, { q: Math.PI, r: 14, dy: -54 });
    },
  ),
  belch: ofPieces(
    2.1,
    566,
    [
      [0.1, 'typePoison'],
      [0.95, 'impact'],
    ],
    () => {
      K.dk(0.45);
      K.size('A', 1.16, 0.1, 0.55);
      K.sway(0.2, 0.55, 3, 40);
      K.icon('bayas', 'rojo', 0.05, 0.4, { w: 'A', r: 12, dy: -70 });
      K.jet('acido', { t0: 0.55, t1: 1.3, r0: 10, r1: 30, spr: 90, n: 44, arc: 0 });
      K.clouds('acido', { t0: 0.7, t1: 2, n: 14, from: 'M', r: 22, W: 150, H: 90 });
      K.waves('veneno', { t0: 0.55, n: 5, gap: 0.13, r1: 70 });
      K.quake(0.55, 1.3, 5);
      K.hit(0.95, 'acido', { R: 120, star: 0, ring: 100, n: 20 });
    },
  ),
  'clear-smog': ofPieces(
    1.7,
    858,
    [
      [0.1, 'typePoison'],
      [0.57, 'volley'],
      [0.77, 'volley'],
    ],
    () => {
      K.dk(0.15);
      K.shots('nube', 'luz', {
        n: 4,
        t0: 0.12,
        gap: 0.1,
        fl: 0.45,
        r: 17,
        arc: 36,
        spr: 60,
        face: 0,
        pop: 0.6,
      });
      K.clouds('luz', { t0: 0.5, t1: 1.65, n: 12, r: 16, W: 130 });
      K.rings('luz', { w: 'D', t0: 0.9, n: 2, R0: 80, R1: 14 });
      K.blink(0.55, 1.1, 5);
      K.rise('brillo', 'luz', { w: 'D', n: 10, t0: 0.8, r: 6 });
    },
  ),
  coil: ofPieces(1.9, 809, [[0.1, 'typePoison']], (t, _s, A) => {
    K.dk(0.35);
    const u = soft(span(t, 0.1, 0.8)),
      e = 1 - span(t, 1.6, 1.85);
    for (let i = 0; i < 3; i++) {
      const o = (p0: number) => {
        const X: Point[] = [];
        for (let k = 0; k <= 12; k++) {
          const q = p0 + (k / 12) * Math.PI,
            w = cl((i + (q % TAU) / TAU) / 3);
          if (w > u) break;
          X.push([A.x + Math.cos(q) * (70 - w * 22), A.foot - 6 - w * 96 + Math.sin(q) * 15]);
        }
        return X;
      };
      const f = o(0),
        b = o(Math.PI);
      if (f.length > 1) K.ln(f, 9 * e, 'veneno');
      if (b.length > 1) K.ln(b, 9 * e, 'veneno', 1, 1);
    }
    K.size('A', 0.92, 0.6, 1.2);
    K.rings('veneno', { t0: 1, n: 1 });
    [-24, 0, 24].forEach((x, i) =>
      K.icon('flecha', 'veneno', 1.1 + i * 0.08, 1.85, { w: 'A', dx: x, dy: -84, r: 11 }),
    );
  }),
  'cross-poison': ofPieces(
    1.6,
    1194,
    [
      [0.1, 'typePoison'],
      [0.42, 'cut'],
      [0.54, 'cut'],
    ],
    () => {
      K.dk(0.4);
      K.run(0.1, 0.36, 1, 1.35);
      K.cuts('veneno', {
        t0: 0.42,
        n: 2,
        gap: 0.1,
        q: 0.75,
        dq: 1.6,
        L: 72,
        w: 19,
        c: 8,
        len: 0.42,
      });
      K.hit(0.54, 'veneno', { star: 0, R: 80, n: 16, flash: 0.25 });
      K.rise('burbuja', 'veneno', { w: 'D', n: 9, t0: 0.6, r: 6, W: 90, h: 70 });
    },
  ),
  'gastro-acid': ofPieces(1.9, 1300, [[0.1, 'typePoison']], (t, _s, _A, D) => {
    K.dk(0.4);
    K.jet('acido', { t0: 0.15, t1: 0.7, r0: 6, r1: 12, spr: 26, arc: 74, n: 30 });
    for (let i = 0; i < 7; i++) {
      const u = span(t, 0.75 + i * 0.05, 1.6);
      if (u > 0 && u < 1)
        K.F(D.x + (i - 3) * 15, D.y - 44 + u * 80, 9 * (1 - u * 0.5), 0.1, 'acido');
    }
    K.tint('D', 'acido', 0.6, 0.7, 1.8);
    K.icon('candado', 'acido', 1.05, 1.85, { r: 16, dy: -62 });
  }),
  'gunk-shot': ofPieces(
    2.1,
    1375,
    [
      [0.05, 'typePoison'],
      [0.95, 'explosion'],
    ],
    () => {
      K.dk(0.5);
      K.gather('veneno', 0.05, 0.5, { w: 'M', R: 70, k: 'piedra', r: 7 });
      K.ball('veneno', 0.55, 0.95, { r: 32, grow: 0.45, arc: 60, tail: 7, k: 'piedra', spin: 9 });
      K.hit(0.95, 'veneno', {
        len: 0.55,
        R: 150,
        n: 44,
        size: 17,
        star: 70,
        ring: 110,
        shake: 10,
        flash: 0.4,
        push: 18,
      });
      K.shots('piedra', 'lodo', {
        w: 'D',
        n: 14,
        t0: 0.96,
        gap: 0.005,
        fl: 0.6,
        spr: 240,
        arc: 80,
        r: 9,
        spin: 7,
        pop: 0,
      });
      K.clouds('veneno', { t0: 1.05, t1: 2.05, n: 9 });
    },
  ),
  'poison-fang': ofPieces(
    1.6,
    1574,
    [
      [0.1, 'typePoison'],
      [0.5, 'bite'],
    ],
    () => {
      K.dk(0.4);
      K.run(0.08, 0.34, 1.05, 1.4, { gap: 80 });
      K.jaws('veneno', 0.16, 0.5, { r: 38 });
      K.hit(0.5, 'veneno', { R: 50, n: 10 });
      K.rain('gota', 'veneno', { n: 8, t0: 0.55, t1: 0.9, r: 7, h: 10, W: 60, slant: 0 });
      K.tint('D', 'veneno', 0.55, 0.6, 1.4);
      skull(0.85, 1.5);
    },
  ),
  'poison-gas': ofPieces(1.9, 1680, [[0.1, 'typePoison']], () => {
    K.dk(0.3);
    K.jet('veneno', { t0: 0.15, t1: 1, r0: 5, r1: 14, spr: 80, n: 14, arc: 0 });
    K.clouds('veneno', { t0: 0.35, t1: 1.85, n: 18, from: 'M', r: 20, W: 170, H: 90 });
    K.tint('D', 'veneno', 0.4, 0.9, 1.8);
  }),
  'poison-jab': ofPieces(
    1.5,
    1817,
    [
      [0.1, 'typePoison'],
      [0.46, 'sting'],
    ],
    () => {
      K.dk(0.35);
      K.run(0.12, 0.36, 0.95, 1.3, { e: inn, back: 8 });
      K.strike('cuerno', 'veneno', 0.3, 0.46, { r: 34, dist: 90, hold: 0.2 });
      K.hit(0.46, 'veneno', { R: 90, open: 1.4, n: 20, star: 46 });
      K.rise('burbuja', 'veneno', { w: 'D', n: 8, t0: 0.6, r: 6, W: 70, h: 60 });
    },
  ),
  'poison-powder': ofPieces(1.9, 2047, [[0.1, 'typePoison']], () => {
    K.dk(0.3);
    K.clouds('veneno', { t0: 0.3, t1: 1.3, n: 8, r: 11, W: 110, H: 40, from: 'M' });
    K.rain('bola', 'veneno', { n: 34, t0: 0.3, t1: 1.3, r: 4, slant: 0, fl: 0.8, h: 50, pop: 0 });
    K.tint('D', 'veneno', 0.45, 0.9, 1.8);
    skull(1.1, 1.85, { r: 12 });
  }),
  'poison-sting': ofPieces(
    1.2,
    2153,
    [
      [0.1, 'typePoison'],
      [0.32, 'volley'],
      [0.52, 'volley'],
    ],
    () => {
      K.dk(0.2);
      K.shots('aguja', 'veneno', { n: 3, t0: 0.1, gap: 0.1, fl: 0.22, arc: 6, r: 12, spr: 30 });
    },
  ),
  sludge: ofPieces(
    1.6,
    2104,
    [
      [0.1, 'typePoison'],
      [0.54, 'volley'],
      [0.74, 'volley'],
      [0.94, 'volley'],
    ],
    () => {
      K.dk(0.35);
      K.shots('gota', 'veneno', {
        n: 5,
        t0: 0.12,
        gap: 0.1,
        fl: 0.42,
        arc: 56,
        r: 14,
        spr: 60,
        tail: 3,
        face: 0,
      });
      K.clouds('veneno', { t0: 0.7, t1: 1.55, n: 6, r: 11, W: 90, H: 30 });
      K.tint('D', 'veneno', 0.4, 0.6, 1.4);
    },
  ),
  'sludge-bomb': ofPieces(
    1.9,
    2396,
    [
      [0.1, 'typePoison'],
      [0.57, 'volley'],
      [0.73, 'volley'],
      [0.89, 'impact'],
    ],
    () => {
      K.dk(0.45);
      [0, 1, 2].forEach((i) => {
        const T = 0.15 + i * 0.16;
        K.ball('veneno', T, T + 0.42, {
          r: 18 + i * 3,
          arc: 70,
          tail: 6,
          to: [K.pos('D')[0] + (i - 1) * 26, K.pos('D')[1] + (i % 2) * 18],
        });
        K.hit(T + 0.42, 'veneno', {
          w: [K.pos('D')[0] + (i - 1) * 26, K.pos('D')[1] + (i % 2) * 18],
          R: 80,
          n: 18,
          star: 38,
          ring: 60,
          shake: 6,
        });
      });
      K.blink(0.57, 1.3, 9);
      K.clouds('oscuro', { t0: 0.9, t1: 1.85, n: 7, r: 14 });
    },
  ),
  'sludge-wave': ofPieces(
    2.1,
    2533,
    [
      [0.1, 'typePoison'],
      [1, 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.45);
      const far = Math.abs(D.x - A.x) / 252,
        u = soft(span(t, 0.15, 1.05)),
        e = K.env(0.1, 1.9, 0.2, 0.4);
      for (let i = 0; i < 18; i++) {
        const w = i / 17,
          x = A.x + z * (u * 340 - 40 - w * 200) * far,
          H = 86 * Math.sin(Math.PI * (1 - w) * 0.7) * e;
        for (let k = 0; k < 6; k++)
          K.F(
            x + z * (k / 5) ** 3 * 22 + (rnd(i * 7 + k) - 0.5) * 16,
            mix(A.foot, D.foot, cl(((x - A.x) * z) / 252 / far)) -
              (H * k) / 5 +
              (rnd(i * 5 + k) - 0.5) * 12,
            (13 + 9 * rnd(i + k * 3)) * e,
            0.1 + w * 0.3,
            'veneno',
            k < 2 ? 1 : 0,
          );
      }
      K.rise('burbuja', 'acido', { w: 'D', n: 14, t0: 0.8, W: 160, r: 7, h: 90 });
      K.hit(1, 'veneno', { R: 110, n: 20, star: 0, shake: 6 });
      K.tint('D', 'veneno', 0.5, 1, 2);
    },
  ),
  smog: ofPieces(
    1.7,
    2453,
    [
      [0.1, 'typePoison'],
      [0.65, 'impact'],
    ],
    () => {
      K.dk(0.35);
      K.clouds('oscuro', { t0: 0.2, t1: 1.6, n: 13, from: 'M', r: 17, W: 130, H: 80 });
      K.jet('oscuro', { t0: 0.12, t1: 0.6, r0: 4, r1: 11, n: 16, spr: 30 });
      K.sway(0.7, 1.4, 2, 30, 'D');
      K.hit(0.65, 'oscuro', { n: 0, star: 0, ring: 40, push: 4, sp: 6 });
    },
  ),
  toxic: ofPieces(
    2,
    2621,
    [
      [0.1, 'typePoison'],
      [0.52, 'volley'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.55);
      K.shots('gota', 'veneno', {
        n: 1,
        t0: 0.1,
        fl: 0.42,
        arc: 100,
        r: 18,
        spr: 0,
        pop: 0,
        face: 0,
      });
      for (let i = 0; i < 26; i++) {
        const u = (t - 0.52 - rnd(i) * 0.7) / 0.6;
        if (u > 0 && u < 1)
          K.F(D.x + (rnd(i + 3) - 0.5) * 90, D.foot - u * 110, 12 * (1 - u), u, 'veneno', i % 2);
      }
      K.tint('D', 'veneno', 0.75, 0.6, 1.95);
      K.icon('calavera', 'veneno', 0.8, 1.9, { r: 30, dy: -20, mode: 'beat' });
      K.rings('veneno', { w: 'D', t0: 0.8, n: 3, gap: 0.22 });
    },
  ),
  'toxic-spikes': ofPieces(
    1.7,
    2975,
    [
      [0.1, 'typePoison'],
      [0.6, 'volley'],
      [0.75, 'volley'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.25);
      K.shots('pua', 'veneno', {
        n: 8,
        t0: 0.1,
        gap: 0.05,
        fl: 0.5,
        arc: 90,
        to: [D.x, D.foot - 4],
        spr: 130,
        r: 11,
        spin: 9,
        pop: 0.4,
      });
      for (let i = 0; i < 8; i++) {
        const u = span(t, 0.6 + i * 0.05, 0.66 + i * 0.05) * (1 - span(t, 1.5, 1.7));
        K.gl('pua', D.x + (i - 3.5) * 24, D.foot - 2 + (i % 2) * 9, 10 * u, 0, 'veneno');
      }
      K.clouds('veneno', { w: [D.x, D.foot - 8], t0: 0.9, t1: 1.65, n: 6, r: 8, W: 180, H: 14 });
    },
  ),
  venoshock: ofPieces(
    1.8,
    3019,
    [
      [0.3, 'typePoison'],
      [0.61, 'volley'],
      [0.76, 'volley'],
      [0.95, 'impact'],
    ],
    (_t, s) => {
      K.dk(0.5);
      K.beam('veneno', 0.3, 1, { w: 13, jag: 16, over: 20 });
      K.shots('gota', 'acido', { n: 10, t0: 0.35, gap: 0.05, fl: 0.26, r: 8, arc: 16 });
      K.hit(0.95, 'veneno', { R: 120, n: 30, star: 60, ring: 100, shake: 8, flash: 0.35 });
      skull(1.05, 1.7, { r: 18, dy: 0, mode: 'beat' });
      K.crackle(0.95, 1.6, { p: 'veneno', s: 2 });
    },
  ),
};

export default MOVES;
