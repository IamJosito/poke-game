import { OwnMove } from '../frame';
import { boltPts, dim, light, sparks } from '../kit';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';

type Point = [x: number, y: number];

const MOVES: Record<string, OwnMove> = {
  charge: ofPieces(1.8, 186, [[0.05, 'typeElectric']], () => {
    K.dk(0.5);
    K.crackle(0.1, 1.5, { w: 'A', n: 6, R: 58 });
    K.gather('elec', 0.05, 1.1, { R: 110, n: 26 });
    [0.4, 0.8, 1.15].forEach((T, i) =>
      K.rings('elec', { t0: T, n: 1, R0: 96 - i * 10, R1: 22, len: 0.35 }),
    );
    K.tint('A', 'elec', 0.55, 1.1, 1.75);
    K.flash(1.3, 0.3);
    K.rings('elec', { t0: 1.3, n: 1, R1: 110 });
  }),
  'charge-beam': ofPieces(
    1.8,
    478,
    [
      [0, 'charge'],
      [0.42, 'typeElectric'],
    ],
    () => {
      K.dk(0.5);
      K.crackle(0.05, 0.5, { w: 'A', R: 46 });
      K.beam('elec', 0.42, 1.1, { w: 9, jag: 22, tw: 0 });
      K.beam('luz', 0.5, 1.02, { w: 3, tw: 11, wave: 9 });
      K.drain('elec', { t0: 0.95, t1: 1.3, n: 8, r: 5 });
      K.tint('A', 'elec', 0.4, 1.35, 1.75);
    },
  ),
  discharge: ofPieces(
    1.9,
    553,
    [
      [0.05, 'typeElectric'],
      [0.55, 'typeElectric'],
      [0.66, 'impact'],
      [0.73, 'typeElectric'],
    ],
    (_t, _s, A) => {
      K.dk(0.6);
      K.crackle(0.05, 0.6, { w: 'A', n: 7, R: 52 });
      for (let i = 0; i < 10; i++) {
        const q = (i / 10) * TAU + 0.3;
        K.bolt(0.55 + (i % 3) * 0.09, {
          from: 'A',
          to: [A.x + Math.cos(q) * 210, A.y + Math.sin(q) * 120],
          w: 4,
          amp: 34,
          len: 0.42,
          ring: 0,
        });
      }
      K.bolt(0.6, { from: 'A', w: 7, len: 0.4 });
      K.bolt(0.8, { from: 'A', w: 6, len: 0.4 });
      K.flash(0.55, 0.5);
      K.hit(0.66, 'elec', { star: 0 });
      K.crackle(0.8, 1.6);
    },
  ),
  'eerie-impulse': ofPieces(1.8, 814, [[0.1, 'typeElectric']], (t, _s, A, D) => {
    K.dk(0.5);
    for (let i = 0; i < 4; i++) {
      const a = (t - 0.2 - i * 0.18) / 0.6;
      if (a > 0 && a < 1) {
        const P: Point[] = [];
        for (let k = 0; k <= 16; k++) {
          const v = k / 16 - 0.5;
          P.push([
            mix(A.mx, D.x, a) + (k % 2 ? 8 : -8),
            mix(A.my, D.y, a) + v * 120 * (0.4 + a * 0.6),
          ]);
        }
        K.ln(P, 3.6, 'rosa', 1 - a * 0.3);
      }
    }
    K.tint('D', 'rosa', 0.45, 0.8, 1.7);
    K.icon('flecha', 'rosa', 1, 1.75, { q: Math.PI, dy: -10, r: 17 });
    K.sway(0.8, 1.4, 3, 50, 'D');
  }),
  'electric-terrain': ofPieces(2.2, 1044, [[0.1, 'typeElectric']], (t, s) => {
    K.dk(0.5);
    K.hop(0.05, 0.3);
    for (let j = 0; j < 5; j++) {
      const u = out(span(t, 0.3 + j * 0.08, 0.7 + j * 0.08)),
        y = (132 + j * 24) * (s.h / 238),
        P: Point[] = [];
      if (u) {
        for (let i = 0; i <= 22; i++)
          P.push([
            s.w / 2 + (i / 22 - 0.5) * (s.w + 28) * u,
            y + (rnd(i + j * 30 + Math.floor(t * 12)) - 0.5) * 11,
          ]);
        K.ln(P, 2.4, 'elec', K.env(0.3, 2.15), 1);
      }
    }
    K.rise('chispa', 'elec', { w: 'A', n: 16, t0: 0.6, W: 260, h: 70 });
    K.rise('chispa', 'elec', { w: 'D', n: 16, t0: 0.6, W: 260, h: 70 });
    K.wash('elec', 0.16, 0.5, 2.1);
    K.flash(0.32, 0.35);
  }),
  'electro-ball': ofPieces(
    1.7,
    1057,
    [
      [0.05, 'typeElectric'],
      [0.88, 'impact'],
    ],
    () => {
      K.dk(0.5);
      K.crackle(0.05, 0.5, { w: 'M', R: 26 });
      const c = K.ball('elec', 0.5, 0.88, { r: 24, e: soft, tail: 5 });
      K.crackle(0.5, 0.9, { w: c, R: 30, n: 5 });
      K.hit(0.88, 'elec', { R: 100, n: 24, flash: 0.3 });
      K.crackle(0.95, 1.55);
    },
  ),
  'magnet-rise': ofPieces(1.9, 1163, [[0.1, 'typeElectric']], (t, s, A) => {
    K.dk(0.4);
    s.a.y -= 40 * soft(span(t, 0.2, 0.7)) * (1 - soft(span(t, 1.55, 1.85))) + Math.sin(t * 6) * 3;
    for (let i = 0; i < 4; i++) {
      const a = (t * 1.3 + i / 4) % 1;
      s.back.ring.push([
        A.x,
        A.foot - 4 - a * 38,
        56 * (1 - a * 0.4),
        0.24,
        (1 - a) * K.env(0.2, 1.7),
        'elec',
      ]);
    }
    K.crackle(0.3, 1.6, { w: [A.x, A.foot - 14], R: 34, n: 3 });
  }),
  'magnetic-flux': ofPieces(1.9, 1362, [[0.1, 'typeElectric']], (t, _s, A) => {
    K.dk(0.4);
    const u = K.env(0.15, 1.8, 0.4, 0.3);
    for (const v of [-1, 1])
      for (let j = 1; j < 4; j++) {
        const P: Point[] = [];
        for (let k = 0; k <= 18; k++) {
          const q = (k / 18) * Math.PI;
          P.push([A.x + v * Math.sin(q) * j * 30 * u, A.y - Math.cos(q) * (34 + j * 17)]);
        }
        K.ln(P, 2.6, v < 0 ? 'rojo' : 'aural', u * (0.55 + 0.4 * Math.sin(t * 12 - j * 2)));
      }
    K.orbit('chispa', 'elec', { n: 5, R: 50, spd: 8, r: 6 });
  }),
  nuzzle: ofPieces(
    1.5,
    1282,
    [
      [0.1, 'typeElectric'],
      [0.48, 'blow'],
      [0.64, 'blow'],
      [0.8, 'blow'],
    ],
    () => {
      K.dk(0.25);
      K.run(0.1, 0.4, 1, 1.35, { arc: 8, gap: 50 });
      K.lean(0.42, 0.56, 0.3);
      K.lean(0.58, 0.72, 0.3);
      K.lean(0.74, 0.88, 0.3);
      [0.48, 0.64, 0.8].forEach((T, i) =>
        K.hit(T, 'elec', { n: 0, star: 20, ring: 34, sp: 8, push: 4, shake: 2 }),
      );
      K.crackle(0.5, 1.3, { R: 34 });
      K.icon('corazon', 'hada', 0.85, 1.4, { r: 9, dy: -56 });
    },
  ),
  'shock-wave': ofPieces(
    1.6,
    1543,
    [
      [0.1, 'typeElectric'],
      [0.62, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.5);
      const u = span(t, 0.3, 0.62),
        P: Point[] = [];
      if (t > 0.25 && t < 0.9) {
        for (let i = 0; i <= 20; i++) {
          const v = (i / 20) * u;
          P.push([
            mix(A.x, D.x, v),
            mix(A.foot - 6, D.foot - 6, v) - (i % 2) * 26 * Math.sin((Math.PI * i) / 20 + 0.4),
          ]);
        }
        K.ln(P, 6 * (1 - span(t, 0.7, 0.9)), 'elec');
      }
      K.rings('elec', { t0: 0.15, n: 2, sq: 0.3, dy: 58, R1: 70 });
      K.hit(0.62, 'elec', { R: 80, flash: 0.25, sp: 24 });
      K.crackle(0.7, 1.4);
    },
  ),
  spark: ofPieces(
    1.5,
    1525,
    [
      [0.05, 'typeElectric'],
      [0.48, 'blow'],
    ],
    () => {
      K.dk(0.35);
      K.crackle(0.05, 0.55, { w: 'A', n: 6, R: 50 });
      K.tint('A', 'elec', 0.5, 0.05, 0.6);
      K.run(0.18, 0.48, 0.95, 1.3, { e: inn, arc: 6 });
      K.hit(0.48, 'elec', { R: 90, sp: 30, n: 10 });
      K.crackle(0.5, 1.2);
    },
  ),
  thunder: ofPieces(
    2.2,
    1724,
    [
      [0.1, 'typeElectric'],
      [0.86, 'typeElectric'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.8);
      K.hop(0.08, 0.34, 10);
      for (let i = 0; i < 7; i++) {
        const u = out(span(t, 0.1 + i * 0.04, 0.5));
        K.pf(
          D.x + (i - 3) * 44,
          mix(-40, 10 + (i % 2) * 9, u),
          32,
          u * (1 - span(t, 1.8, 2.15)),
          'oscuro',
          0,
        );
      }
      K.bolt(0.86, { w: 15, amp: 60, len: 0.5, n: 7 });
      K.bolt(0.9, { w: 6, x: -60, amp: 70, len: 0.45 });
      K.bolt(0.92, { w: 6, x: 64, amp: 70, len: 0.45 });
      K.flash(0.86, 0.8);
      K.quake(0.86, 1.5, 9);
      K.hit(0.88, 'elec', { R: 150, n: 34, size: 14, star: 70, ring: 130, sp: 40 });
      K.cracks('elec', 0.9, 1.8);
      K.crackle(1.1, 2, { n: 7, R: 60 });
    },
  ),
  'thunder-fang': ofPieces(
    1.6,
    2016,
    [
      [0.1, 'typeElectric'],
      [0.52, 'typeElectric'],
    ],
    () => {
      K.dk(0.5);
      K.run(0.08, 0.34, 1.05, 1.4, { gap: 78 });
      K.jaws('elec', 0.16, 0.52, { r: 44 });
      K.bolt(0.52, { w: 6, len: 0.3 });
      K.hit(0.52, 'elec', { R: 60, sp: 20 });
      K.crackle(0.6, 1.3, { n: 5 });
    },
  ),
  'thunder-punch': ofPieces(
    1.6,
    2184,
    [
      [0.1, 'typeElectric'],
      [0.52, 'punch'],
    ],
    () => {
      K.dk(0.5);
      K.run(0.14, 0.4, 1, 1.35, { gap: 76 });
      K.crackle(0.1, 0.5, { w: 'A', R: 40 });
      K.strike('puno', 'elec', 0.32, 0.52, { r: 26, dist: 90 });
      K.hit(0.52, 'elec', { R: 90, flash: 0.4, shake: 7, star: 58 });
      for (let i = 0; i < 6; i++)
        K.bolt(0.54, {
          from: 'D',
          to: [K.pos('D')[0] + Math.cos(i * 1.05) * 110, K.pos('D')[1] + Math.sin(i * 1.05) * 80],
          w: 3.4,
          len: 0.32,
          ring: 0,
          amp: 22,
          n: 5,
        });
      K.crackle(0.8, 1.35);
    },
  ),
  'thunder-shock': ofPieces(
    1.4,
    2321,
    [
      [0.05, 'typeElectric'],
      [0.36, 'typeElectric'],
      [0.5, 'impact'],
      [0.56, 'typeElectric'],
    ],
    () => {
      K.dk(0.4);
      K.crackle(0.05, 0.35, { w: 'A', R: 40, n: 3 });
      K.bolt(0.36, { from: 'M', w: 3.6, amp: 34, len: 0.34, ring: 0 });
      K.bolt(0.56, { from: 'M', w: 3, amp: 30, len: 0.3, ring: 0 });
      K.hit(0.5, 'elec', { n: 0, star: 26, ring: 40, sp: 12, push: 5 });
      K.crackle(0.55, 1.2, { n: 3, R: 34 });
    },
  ),
  'thunder-wave': ofPieces(1.7, 2427, [[0.1, 'typeElectric']], (t, s) => {
    K.dk(0.45);
    K.waves('elec', { t0: 0.15, n: 6, gap: 0.12, len: 0.5, sq: 1.2, r1: 48 });
    K.crackle(0.7, 1.6, { n: 6, R: 46, s: 2.2 });
    K.tint('D', 'elec', 0.4, 0.7, 1.6);
    if (t > 0.7 && t < 1.55) s.d.x += Math.floor(t * 14) % 2 ? 3 : -3;
    for (const y of [-26, 0, 26])
      K.rings('elec', { w: 'D', t0: 0.8, n: 1, sq: 0.22, dy: y, R0: 80, R1: 44, len: 0.6 });
  }),
  'zap-cannon': ofPieces(
    2.4,
    2502,
    [
      [0.05, 'typeElectric'],
      [1.25, 'explosion'],
    ],
    (_t, s) => {
      K.dk(0.7);
      K.gather('elec', 0.05, 0.8, { w: 'M', R: 90, n: 30 });
      K.crackle(0.2, 0.85, { w: 'M', R: 34, n: 6 });
      const c = K.ball('elec', 0.85, 1.25, { r: 34, grow: 0.7, e: inn, tail: 9 });
      K.crackle(0.8, 1.25, { w: c, n: 7, R: 44, s: 2.4 });
      K.hit(1.25, 'elec', {
        len: 0.55,
        R: 160,
        n: 44,
        size: 18,
        star: 80,
        ring: 140,
        flash: 0.7,
        shake: 10,
        sp: 44,
      });
      for (let i = 0; i < 8; i++)
        K.bolt(1.27, {
          from: 'D',
          to: [K.pos('D')[0] + Math.cos(i * 0.8) * 180, K.pos('D')[1] + Math.sin(i * 0.8) * 110],
          w: 5,
          len: 0.45,
          ring: 0,
        });
      K.crackle(1.5, 2.2, { n: 7, R: 56 });
    },
  ),
  thunderbolt: {
    duration: 1.9,
    sounds: [
      [0.1, 'typeElectric'],
      [0.5, 'typeElectric'],
      [0.55, 'impact'],
    ],
    draw(t, s, A, D) {
      dim(s, 0.62, 0, 0.25, 1.35, 1.8);
      s.a.y = -6 * Math.sin(Math.PI * span(t, 0.1, 0.4));
      if (t < 0.42)
        for (let i = 0; i < 4; i++) {
          const q = Math.floor(t * 18) * 7 + i,
            a = rnd(q) * TAU;
          s.front.bolt.push([
            boltPts(
              q,
              A.x + Math.cos(a) * 26,
              A.y - 12 + Math.sin(a) * 30,
              A.x + Math.cos(a) * 62,
              A.y - 12 + Math.sin(a) * 58,
              4,
              14,
            ),
            1.6,
          ]);
        }
      for (const [at, n, w] of [
        [0.42, 0, 5],
        [0.62, 1, 5],
        [0.86, 2, 8],
      ]) {
        const a = (t - at) / (n === 2 ? 0.34 : 0.2);
        if (a < 0 || a > 1) continue;
        const q = n * 40 + Math.floor(a * 3) * 9,
          P = boltPts(q, D.x + [-46, 40, 6][n], -8, D.x, D.foot - 14, 8, 44);
        s.front.bolt.push([P, w * (1 - a * 0.75)]);
        for (const [i, b] of [2, 4, 5].entries()) {
          const [x, y] = P[b];
          s.front.bolt.push([
            boltPts(q + b, x, y, x + (i % 2 ? 1 : -1) * (34 + 20 * rnd(q + i)), y + 30, 4, 16),
            w * 0.38 * (1 - a),
          ]);
        }
        if (n === 2) s.flash = 0.55 * (1 - a * 3);
        s.front.ring.push([D.x, D.foot - 6, 20 + 62 * out(a), 0.28, 1 - a, 'e']);
        light(s, D.x, D.y, 190, '255,235,110', 1 - a);
        s.shake = (1 - a) * (n === 2 ? 5 : 2.5);
        s.d.hit = 0.42 * (1 - a);
      }
      if (t > 0.45 && t < 1.6) {
        s.d.x = Math.sin(t * 90) * 2.2;
        const f = 1 - span(t, 1.2, 1.6);
        for (let i = 0; i < 4; i++) {
          const q = Math.floor(t * 16) * 5 + i,
            x = D.x + (rnd(q) - 0.5) * 84,
            y = D.y + (rnd(q + 1) - 0.5) * 80;
          if (rnd(q + 2) < f)
            s.front.bolt.push([
              boltPts(q, x, y, x + (rnd(q + 3) - 0.5) * 50, y + (rnd(q + 4) - 0.5) * 44, 4, 14),
              1.7,
            ]);
        }
        light(s, D.x, D.y, 90, '255,235,110', 0.45 * f);
      }
      sparks(s, 0.86, D.x, D.foot - 10, { n: 26, R: 90, ang: -Math.PI / 2, open: Math.PI, c: 'e' });
    },
  },
};

export default MOVES;
