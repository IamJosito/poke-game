import { OwnMove } from '../frame';
import { inn, soft, span } from '../maths';
import { K, ofPieces } from '../pieces';

type Point = [x: number, y: number];

export default {
  'dragon-breath': ofPieces(
    1.8,
    403,
    [
      [0.1, 'typeDragon'],
      [0.55, 'impact'],
    ],
    () => {
      K.dk(0.5);
      K.jet('dragon', { t0: 0.2, t1: 1.1, r0: 6, r1: 18, spr: 70, n: 50, amp: 12, f: 9 });
      K.jet('sombra', { t0: 0.24, t1: 1, r0: 3, r1: 8, spr: 90, n: 20 });
      K.blink(0.6, 1.4, 7);
      K.crackle(1.1, 1.7, { p: 'dragon', n: 4 });
    },
  ),
  'dragon-claw': ofPieces(
    1.7,
    478,
    [
      [0.05, 'typeDragon'],
      [0.44, 'cut'],
    ],
    () => {
      K.dk(0.5);
      K.run(0.12, 0.4, 1.05, 1.4, { arc: 30 });
      K.aura('dragon', { t0: 0.05, t1: 0.5, n: 20 });
      K.cuts('dragon', {
        t0: 0.44,
        n: 3,
        gap: 0.03,
        q: 0.95,
        L: 84,
        w: 21,
        sep: 26,
        c: 20,
        len: 0.46,
      });
      K.hit(0.54, 'dragon', { R: 100, n: 24, star: 0, ring: 90, flash: 0.3, shake: 7 });
    },
  ),
  'dragon-dance': ofPieces(2.1, 646, [[0.1, 'typeDragon']], (t, _s, A) => {
    K.dk(0.6);
    K.spin(0.15, 0.7, 1);
    K.spin(0.75, 1.25, -1);
    for (const k of [0, 1])
      for (let i = 0; i < 26; i++) {
        const u = i / 26,
          e = K.env(0.1, 1.95, 0.3, 0.3),
          q = u * 5 - t * 7 + k * Math.PI,
          Z = Math.sin(q);
        K.F(
          A.x + Math.cos(q) * (62 - u * 18),
          A.foot - 8 - u * 130,
          (13 - u * 6) * e,
          0.1 + u * 0.4,
          k ? 'dragon' : 'veneno',
          Z < 0 ? 1 : 0,
        );
      }
    [-1, 1].forEach((k) =>
      K.icon('flecha', 'dragon', 1.35, 2.05, { w: 'A', dx: k * 22, dy: -84, r: 13 }),
    );
  }),
  'dragon-pulse': ofPieces(
    2,
    783,
    [
      [0, 'charge'],
      [0.55, 'typeDragon'],
      [0.92, 'explosion'],
    ],
    (t) => {
      K.dk(0.65);
      K.gather('dragon', 0.05, 0.5, { w: 'M', R: 80, n: 24 });
      const c = K.ball('dragon', 0.52, 0.92, {
        r: 25,
        tail: 12,
        wob: 9,
        gap: 0.04,
        grow: 0.45,
        e: soft,
      });
      if (t > 0.5 && t < 0.92)
        for (const k of [-1, 1])
          K.gl('cuerno', c[0], c[1] + k * 17, 13, K.ang() + Math.PI + k * 0.5, 'dragon');
      K.beam('dragon', 0.55, 1, { w: 6, tw: 16, k: 'veneno', wave: 6 });
      K.hit(0.92, 'dragon', {
        R: 130,
        n: 34,
        size: 16,
        star: 56,
        ring: 120,
        shake: 8,
        flash: 0.35,
      });
    },
  ),
  'dragon-rush': ofPieces(
    2,
    889,
    [
      [0.05, 'typeDragon'],
      [0.82, 'heavyBlow'],
    ],
    (t, _s, _A, _D, z) => {
      K.dk(0.65);
      K.aura('dragon', { t0: 0.05, t1: 0.85, size: 17, n: 40, h: 1.5 });
      K.hop(0.1, 0.5, 40);
      K.run(0.56, 0.82, 1.3, 1.65, { e: inn, back: 0, gap: 34 });
      const [x, y, h] = K.pos('A');
      if (t > 0.56 && t < 0.84)
        for (let i = 0; i < 24; i++) {
          const u = i / 23;
          K.F(
            x + z * (h * 0.5 - u * 150),
            y + Math.sin(u * 9 + t * 40) * 26 * u,
            22 * (1 - u * 0.7),
            u,
            i % 2 ? 'dragon' : 'veneno',
          );
        }
      K.hit(0.82, 'dragon', {
        len: 0.5,
        R: 150,
        n: 40,
        size: 17,
        star: 80,
        ring: 130,
        shake: 11,
        flash: 0.55,
        push: 24,
      });
    },
  ),
  'dragon-tail': ofPieces(
    1.8,
    1026,
    [
      [0.1, 'typeDragon'],
      [0.62, 'heavyBlow'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.5);
      K.run(0.12, 0.38, 1.1, 1.45);
      K.spin(0.36, 0.74, 1);
      const p = span(t, 0.46, 0.64),
        e = 1 - span(t, 0.85, 1.05),
        P: Point[] = [];
      if (p > 0 && e > 0) {
        for (let i = 0; i <= 16; i++) {
          const w = i / 16;
          P.push([D.x - z * 70 + z * 130 * w * p, D.y + 40 - Math.sin(w * p * 2.6) * 66]);
        }
        K.ln(P, 15 * e, 'dragon');
        K.gl('hoja', ...P[16], 15 * e, z * 1.2, 'veneno');
      }
      K.hit(0.62, 'dragon', { R: 100, n: 20, star: 56, ring: 80, shake: 7 });
      s.d.x += z * 130 * K.env(0.64, 1.5, 0.3, 0.3);
      s.d.op = 1 - 0.8 * K.env(0.7, 1.5, 0.25, 0.3);
    },
  ),
  'dual-chop': ofPieces(
    1.7,
    1101,
    [
      [0.1, 'typeDragon'],
      [0.48, 'cut'],
      [0.72, 'cut'],
    ],
    () => {
      K.dk(0.4);
      K.run(0.1, 0.34, 1.1, 1.45);
      [
        [0.48, -0.9, -14],
        [0.78, -2.2, 14],
      ].forEach(([T, q, dx], i) => {
        K.strike('palma', 'dragon', T - 0.16, T, { r: 25, q, dist: 90, face: 1.57, dx });
        K.cuts('dragon', { t0: T - 0.06, q: i ? 2.2 : 0.9, L: 60, w: 14 });
        K.hit(T, 'dragon', { n: 10, star: 44, ring: 56, R: 80 });
      });
    },
  ),
  outrage: ofPieces(
    2.5,
    1176,
    [
      [0.05, 'typeDragon'],
      [0.62, 'cut'],
      [0.86, 'cut'],
      [1.1, 'cut'],
      [1.34, 'cut'],
      [1.62, 'cut'],
    ],
    () => {
      K.dk(0.75);
      K.tint('A', 'rojo', 0.5, 0.05, 1.9);
      K.aura('dragon', { t0: 0.05, t1: 1.95, size: 18, n: 44, h: 1.6 });
      K.aura('rojo', { t0: 0.1, t1: 1.9, size: 12, n: 24, h: 1.2, b: 0, W: 1.3 });
      K.quake(0.15, 0.5, 4);
      K.run(0.42, 0.6, 1.95, 2.25, { e: inn, gap: 46 });
      [0.62, 0.86, 1.1, 1.34, 1.62].forEach((T, i) => {
        K.cuts(i % 2 ? 'rojo' : 'dragon', {
          t0: T - 0.05,
          q: [0.8, 2.3, 0.1, 1.5, 0.8][i],
          L: 88,
          w: 22,
          n: i === 4 ? 3 : 1,
          sep: 26,
          gap: 0.02,
        });
        K.hit(T, i % 2 ? 'rojo' : 'dragon', {
          n: 8 + i * 4,
          R: 90 + i * 14,
          star: 40 + i * 9,
          ring: 60 + i * 14,
          shake: 6 + i,
          flash: i === 4 ? 0.5 : 0,
        });
        K.hop(T - 0.1, T + 0.08, 10);
      });
    },
  ),
  twister: ofPieces(
    2,
    1313,
    [
      [0.1, 'typeDragon'],
      [0.5, 'typeFlying'],
      [0.8, 'impact'],
    ],
    () => {
      K.dk(0.5);
      K.tornado('dragon', { t0: 0.2, t1: 1.85, R0: 18, R1: 80, h: 1.4, n: 80, r: 7, turns: 3 });
      K.tornado('veneno', {
        t0: 0.3,
        t1: 1.8,
        R0: 12,
        R1: 54,
        h: 1.3,
        n: 40,
        r: 5,
        turns: 2.6,
        spd: 17,
      });
      K.winds('dragon', { n: 5, t0: 0.1, t1: 1, w: 3, amp: 18 });
      K.crackle(0.5, 1.7, { p: 'dragon', n: 3, R: 56 });
    },
  ),
  'outrage:n': ofPieces(
    1.8,
    3430,
    [
      [0, 'typeDragon'],
      [0.32, 'cut'],
      [0.54, 'cut'],
      [0.76, 'cut'],
      [1, 'cut'],
    ],
    () => {
      K.dk(0.7);
      K.tint('A', 'rojo', 0.5, 0, 1.4);
      K.run(0.08, 0.24, 1.25, 1.6, { e: inn, gap: 46 });
      K.aura('dragon', { t0: 0, t1: 1.4, size: 17, n: 40, h: 1.5 });
      [0.32, 0.54, 0.76, 1].forEach((T, i) => {
        K.cuts(i % 2 ? 'rojo' : 'dragon', {
          t0: T - 0.05,
          q: [2.3, 0.8, 1.5, 0.1][i],
          L: 86,
          w: 21,
          n: i === 3 ? 3 : 1,
          sep: 26,
          gap: 0.02,
        });
        K.hit(T, i % 2 ? 'rojo' : 'dragon', {
          n: 10 + i * 5,
          R: 90 + i * 16,
          star: 44 + i * 10,
          ring: 60 + i * 16,
          shake: 6 + i,
          flash: i === 3 ? 0.4 : 0,
        });
      });
    },
  ),
} as Record<string, OwnMove>;
