import { OwnMove } from '../frame';
import { go } from '../kit';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { trapFree } from './trap-free';

type Point = [x: number, y: number];

/** The earth over whoever is under it; [k] how much there is */
const mound = (x: number, y: number, k: number, t: number): void => {
  for (let i = 0; i < 6; i++)
    K.gl(
      'piedra',
      x + (i - 2.5) * 15,
      y - 3 - (i % 2) * 6 + Math.sin(t * 5 + i) * 1.2,
      (12 - Math.abs(i - 2.5) * 2) * k,
      i,
      'lodo',
    );
};

export default {
  'bone-rush': ofPieces(
    1.9,
    279,
    [
      [0.1, 'typeGround'],
      [0.4, 'volley'],
      [0.62, 'volley'],
      [0.84, 'volley'],
      [1.06, 'volley'],
      [1.26, 'punch'],
    ],
    () => {
      K.dk(0.25);
      K.run(0.1, 0.32, 1.45, 1.8);
      [0.4, 0.62, 0.84, 1.06, 1.26].forEach((T, i) => {
        K.strike('hueso', 'luz', T - 0.12, T, {
          r: 23,
          q: i % 2 ? -2.4 : -0.9,
          dist: 60,
          hold: 0.05,
          face: i % 2 ? 0.8 : -0.8,
          tail: 0,
        });
        K.hit(T, 'luz', { n: 0, star: 34, ring: 36, sp: 8, push: 5 });
      });
    },
  ),
  bonemerang: ofPieces(
    2,
    447,
    [
      [0.1, 'typeGround'],
      [0.74, 'impact'],
      [1.04, 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.25);
      K.lean(0.05, 0.3, 0.4);
      const u = span(t, 0.2, 1.55),
        q = u * TAU,
        X = mix(A.x, D.x + z * 36, (1 - Math.cos(q)) / 2),
        Y = mix(A.y, D.y, (1 - Math.cos(q)) / 2) - Math.sin(q) * 60;
      if (u > 0 && u < 1) {
        K.gl('hueso', X, Y, 22, t * 24 * z, 'luz');
        for (let i = 1; i < 4; i++) {
          const w = Math.max(0, u - i * 0.025) * TAU;
          K.gl(
            'hueso',
            mix(A.x, D.x + z * 36, (1 - Math.cos(w)) / 2),
            mix(A.y, D.y, (1 - Math.cos(w)) / 2) - Math.sin(w) * 60,
            19,
            t * 24 * z - i,
            'arena',
            0.3,
          );
        }
      }
      K.hit(0.74, 'luz', { n: 4, star: 44, ring: 50 });
      K.hit(1.04, 'luz', { n: 4, star: 44, ring: 50 });
    },
  ),
  bulldoze: ofPieces(
    1.8,
    522,
    [
      [0.1, 'typeGround'],
      [0.84, 'impact'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.25);
      [0.1, 0.35, 0.6].forEach((T, i) => {
        K.hop(T, T + 0.2, 14);
        K.quake(T + 0.2, T + 0.45, 5);
        K.rings('arena', { t0: T + 0.2, n: 1, sq: 0.26, dy: 60, R1: 100 + i * 40, len: 0.4 });
      });
      K.spikes('piedra', 'lodo', { t0: 0.82, n: 7, h: 20, W: 120, len: 0.4 });
      K.hit(0.84, 'arena', {
        w: [D.x, D.foot - 10],
        n: 16,
        a: -1.57,
        open: 2.4,
        star: 0,
        ring: 0,
        R: 80,
      });
      K.blink(0.84, 1.4, 6);
      K.clouds('arena', { w: [D.x, D.foot - 10], t0: 0.8, t1: 1.7, n: 9, H: 16, W: 170, r: 13 });
    },
  ),
  dig: ofPieces(
    2.1,
    504,
    [
      [0.1, 'typeGround'],
      [1, 'quake'],
    ],
    (t, s, A, D) => {
      K.dk(0.25);
      const g = inn(span(t, 0.1, 0.4)),
        b = soft(span(t, 1.45, 1.8));
      if (t < 0.95) {
        s.a.y = 130 * g;
        s.a.op = 1 - g;
      } else {
        go(s, 1 - b, 0, 20);
        s.a.y += 100 * (1 - out(span(t, 0.95, 1.1))) - 50 * Math.sin(Math.PI * span(t, 0.95, 1.45));
        s.a.op = span(t, 0.95, 1.02);
      }
      K.burst(0.15, A.x, A.foot, { n: 16, R: 70, size: 10, ang: -1.57, open: 2, p: 'lodo' });
      for (let i = 0; i < 9; i++) {
        const u = span(t, 0.4 + i * 0.055, 0.5 + i * 0.055) * (1 - span(t, 0.7 + i * 0.055, 1.2));
        K.gl('piedra', mix(A.x, D.x, i / 8), mix(A.foot, D.foot, i / 8) - 4 * u, 12 * u, i, 'lodo');
      }
      K.hit(1, 'lodo', { a: -1.57, open: 1.8, R: 130, n: 34, size: 13, star: 44 });
      K.cracks('lodo', 1, 1.8);
      s.d.y -= 34 * Math.sin(Math.PI * span(t, 1, 1.4));
    },
  ),
  'drill-run': ofPieces(
    1.8,
    827,
    [
      [0.1, 'typeGround'],
      [0.46, 'volley'],
      [0.66, 'volley'],
      [0.86, 'volley'],
      [1.06, 'blow'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.4);
      K.run(0.12, 0.42, 1.2, 1.55, { e: inn, gap: 74 });
      const e = K.env(0.25, 1.1, 0.1, 0.15),
        [x, y] = K.pos('A');
      if (e) {
        K.gl('taladro', x + z * 58, D.y, 34 * e, Math.sin(t * 90) * 0.06, 'metal', 1, 0, z);
        for (let i = 0; i < 6; i++) {
          const q = t * 22 + i * 1.05;
          K.F(
            x + z * (40 + i * 7),
            D.y + Math.sin(q) * (24 - i * 3),
            7 * e,
            0.3,
            'arena',
            Math.cos(q) < 0,
          );
        }
      }
      for (let i = 0; i < 6; i++)
        K.hit(0.46 + i * 0.1, 'arena', { n: 3, star: 24, ring: 0, sp: 9, push: 5, len: 0.2 });
      K.hit(1.06, 'lodo', { R: 100, n: 20, star: 56 });
    },
  ),
  'earth-power': ofPieces(
    2,
    1026,
    [
      [0.1, 'typeGround'],
      [0.35, 'quake'],
      [0.9, 'explosion'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.5);
      K.hop(0.08, 0.3, 12);
      K.quake(0.3, 0.9, 3);
      K.cracks('rojo', 0.35, 1.8, { L: 110, n: 8 });
      K.lz([D.x, D.foot], 'n', 130, K.env(0.4, 1.8));
      for (let i = 0; i < 40; i++) {
        const u = (t - 0.85 - rnd(i) * 0.5) / 0.55;
        if (u > 0 && u < 1)
          K.F(
            D.x + (rnd(i + 2) - 0.5) * 90,
            D.foot - u * 180,
            17 * (1 - u) ** 0.7,
            u,
            i % 3 ? 'n' : 'lodo',
            i % 2,
          );
      }
      K.shots('piedra', 'lodo', {
        w: [D.x, D.foot],
        to: [D.x, D.foot - 30],
        n: 12,
        t0: 0.86,
        gap: 0.02,
        fl: 0.6,
        spr: 190,
        arc: 150,
        r: 9,
        spin: 7,
        pop: 0,
      });
      K.hit(0.9, 'rojo', { star: 0, ring: 0, n: 0, shake: 9, flash: 0.35 });
      K.blink(0.9, 1.6, 0);
    },
  ),
  earthquake: ofPieces(
    2.3,
    1132,
    [
      [0.1, 'typeGround'],
      [0.45, 'quake'],
    ],
    (t, s) => {
      K.dk(0.3);
      K.hop(0.08, 0.42, 34);
      K.quake(0.42, 1.9, 11);
      for (let i = 0; i < 5; i++) {
        const y = (130 + i * 26) * (s.h / 238),
          P: Point[] = [];
        for (let k = 0; k <= 26; k++)
          P.push([
            ((k * 20 - 4) * s.w) / 512,
            y + Math.sin(k * 0.7 - t * 16 + i) * 7 * K.env(0.42, 1.9),
          ]);
        K.ln(P, 4, i % 2 ? 'lodo' : 'arena', K.env(0.42, 1.95), 1);
      }
      K.cracks('lodo', 0.45, 2.1, { w: 'A', L: 190, n: 9 });
      K.cracks('lodo', 0.55, 2.1, { L: 170, n: 9 });
      for (const w of ['A', 'D'] as const)
        K.spikes('piedra', 'lodo', { w, t0: 0.55, n: 9, h: 30, W: 230, gap: 0.05, len: 0.5 });
      K.clouds('arena', {
        w: [s.w / 2, (190 * s.h) / 238],
        n: 18,
        t0: 0.6,
        t1: 2.2,
        W: s.w + 8,
        H: 60,
        r: 18,
      });
      if (t > 0.5 && t < 1.8) {
        s.d.y -= Math.abs(Math.sin(t * 18)) * 16;
        s.d.hit = Math.floor(t * 9) % 2 ? 0.5 : 0;
      }
    },
  ),
  fissure: ofPieces(2.6, 1176, [[0.1, 'typeGround']], (t, s, A, D, z) => {
    K.dk(0.6);
    K.hop(0.1, 0.4, 24);
    K.quake(0.4, 1.9, 7);
    const u = out(span(t, 0.42, 0.95)),
      o = span(t, 0.95, 1.25) * (1 - span(t, 2.05, 2.4)),
      P: Point[] = [],
      Q: Point[] = [];
    for (let i = 0; i <= 16; i++) {
      const w = (i / 16) * u;
      P.push([mix(A.x, D.x + z * 70, w), mix(A.foot - 10, D.foot + 2, w) + (i % 2 ? 7 : -7)]);
    }
    if (t < 2.4) {
      K.ln(P, 5 + 16 * o, 'oscuro', 1, 1);
      K.ln(P, 2 + 6 * o, 'rojo', o, 1);
    }
    s.back.scorch.push([D.x, D.foot - 2, 96 * o, o]);
    const f = inn(span(t, 1.15, 1.6)),
      r = span(t, 2.15, 2.5);
    s.d.y = 120 * f * (1 - r);
    s.d.op = 1 - f * (1 - r);
    s.d.rot = z * 0.7 * f * (1 - r);
    for (let i = 0; i < 20; i++) {
      const w = (t - 1 - rnd(i) * 0.7) / 0.5;
      if (w > 0 && w < 1)
        K.gl(
          'piedra',
          D.x + (rnd(i + 2) - 0.5) * 180,
          D.foot - Math.sin(w * Math.PI) * 60 * rnd(i + 4),
          9,
          w * 6,
          'lodo',
        );
    }
    K.flash(1.2, 0.4);
    K.clouds('arena', { w: [D.x, D.foot], t0: 1.4, t1: 2.5, n: 10, H: 20, W: 190 });
  }),
  'high-horsepower': ofPieces(
    1.7,
    1561,
    [
      [0.1, 'typeGround'],
      [0.5, 'heavyBlow'],
    ],
    (t, _s, A, D) => {
      K.dk(0.35);
      K.run(0.16, 0.48, 1.05, 1.4, { e: inn, back: 14, arc: 0 });
      K.clouds('arena', { w: 'A', t0: 0.1, t1: 0.8, n: 9, r: 13, H: 20, W: 110 });
      for (let i = 0; i < 5; i++) {
        const u = span(t, 0.2 + i * 0.06, 0.24 + i * 0.06) * (1 - span(t, 0.5, 0.9));
        K.gl('luna', mix(A.x, D.x, i / 6), mix(A.foot, D.foot, i / 6) - 2, 9 * u, -1.57, 'lodo');
      }
      K.strike('pie', 'lodo', 0.36, 0.5, { r: 27, dist: 70, dy: -14, face: -0.7 });
      K.strike('pie', 'lodo', 0.4, 0.54, { r: 27, dist: 70, dy: 18, face: -0.7 });
      K.hit(0.5, 'lodo', { R: 120, n: 28, star: 64, ring: 90, shake: 9, flash: 0.4, push: 20 });
    },
  ),
  'mud-shot': ofPieces(
    1.6,
    1481,
    [
      [0.1, 'typeGround'],
      [0.45, 'volley'],
      [0.65, 'volley'],
      [0.85, 'volley'],
    ],
    () => {
      K.dk(0.25);
      K.jet('lodo', { t0: 0.12, t1: 0.85, r0: 6, r1: 12, spr: 26, n: 26, arc: 22 });
      K.shots('piedra', 'lodo', {
        n: 6,
        t0: 0.15,
        gap: 0.1,
        fl: 0.3,
        r: 10,
        spr: 50,
        spin: 9,
        pop: 0.7,
      });
      K.tint('D', 'lodo', 0.5, 0.6, 1.5);
      K.icon('flecha', 'lodo', 1.05, 1.55, { q: Math.PI, r: 12, dy: -52 });
    },
  ),
  'mud-slap': ofPieces(
    1.3,
    1618,
    [
      [0.1, 'typeGround'],
      [0.44, 'volley'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.15);
      K.lean(0.05, 0.25, 0.4);
      K.shots('gota', 'lodo', {
        n: 6,
        t0: 0.14,
        gap: 0.02,
        fl: 0.3,
        arc: 34,
        r: 10,
        spr: 44,
        face: 0,
      });
      for (let i = 0; i < 5; i++) {
        const u = span(t, 0.48, 0.54) * (1 - span(t, 1.05, 1.25));
        K.gl(
          'bola',
          D.x + (rnd(i) - 0.5) * 60,
          D.y - 20 + (rnd(i + 3) - 0.5) * 40 + span(t, 0.6, 1.2) * 12,
          9 * u,
          0,
          'lodo',
        );
      }
    },
  ),
  'sand-attack': ofPieces(1.3, 1848, [[0.1, 'typeGround']], () => {
    K.dk(0.05);
    K.lean(0.05, 0.28, -0.3);
    K.jet('arena', { t0: 0.14, t1: 0.55, r0: 3, r1: 7, spr: 80, n: 44, arc: 40, life: 0.5 });
    K.clouds('arena', { t0: 0.4, t1: 1.25, n: 8, r: 12, W: 100, H: 60 });
    K.sway(0.5, 1, 3, 40, 'D');
  }),
  'sand-tomb': ofPieces(
    2.1,
    1923,
    [
      [0.1, 'typeGround'],
      [0.7, 'quake'],
    ],
    (_t, s, _A, D) => {
      K.dk(0.3);
      K.jet('arena', { t0: 0.1, t1: 0.4, r1: 9, n: 14 });
      K.tornado('arena', { t0: 0.4, t1: 1.95, R0: 70, R1: 26, h: 0.8, n: 70, r: 5.5, turns: 2.6 });
      s.d.y += 26 * K.env(0.6, 1.9, 0.5, 0.3);
      for (let i = 0; i < 14; i++)
        K.pf(D.x + (i - 6.5) * 13, D.foot + 2, 13, K.env(0.5, 1.95), 'arena', 0);
    },
  ),
  spikes: ofPieces(
    1.6,
    1967,
    [
      [0.08, 'typeGround'],
      [0.58, 'volley'],
      [0.73, 'volley'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.05);
      K.shots('pua', 'metal', {
        n: 9,
        t0: 0.08,
        gap: 0.05,
        fl: 0.5,
        arc: 110,
        to: [D.x, D.foot - 4],
        spr: 120,
        r: 11,
        spin: 10,
        pop: 0.4,
      });
      for (let i = 0; i < 9; i++) {
        const u = span(t, 0.58 + i * 0.05, 0.62 + i * 0.05) * (1 - span(t, 1.42, 1.6));
        K.gl('pua', D.x + (i - 4) * 23, D.foot - 2 + (i % 2) * 9, 11 * u, 0, 'metal');
        if (Math.floor(t * 9) % 9 === i)
          K.gl('brillo', D.x + (i - 4) * 23, D.foot - 10, 7 * u, 0, 'luz');
      }
    },
  ),
  'stomping-tantrum': ofPieces(
    2,
    2414,
    [
      [0.1, 'typeGround'],
      [1.18, 'impact'],
    ],
    (_t, _s, A) => {
      K.dk(0.4);
      K.tint('A', 'rojo', 0.4, 0.05, 1.3);
      K.icon('nube', 'rojo', 0.1, 1.2, { w: 'A', r: 13, dy: -82, mode: 'shake' });
      for (let i = 0; i < 6; i++) {
        const T = 0.12 + i * 0.17;
        K.hop(T, T + 0.13, 15);
        K.quake(T + 0.13, T + 0.26, 6);
        K.burst(T + 0.13, A.x, A.foot - 4, {
          n: 6,
          R: 60,
          size: 9,
          ang: -1.57,
          open: 2.8,
          p: 'lodo',
          life: 0.3,
          seed: i * 9,
        });
        K.spikes('piedra', 'lodo', { t0: T + 0.24, n: 3, h: 26, W: 90, len: 0.28, q: i });
      }
      K.blink(0.5, 1.5, 7);
      K.hit(1.18, 'lodo', { R: 100, n: 20, star: 50, shake: 8 });
    },
  ),
  'dig:1': ofPieces(1.3, 703, [[0.1, 'typeGround']], (t, s, A) => {
    K.dk(0.2);
    const g = inn(span(t, 0.15, 0.65));
    s.a.x += Math.sin(t * 60) * 3 * K.env(0.05, 0.65);
    s.a.y += 130 * g;
    s.a.op = 1 - span(t, 0.52, 0.65);
    for (let i = 0; i < 26; i++) {
      const u = (t - 0.1 - rnd(i) * 0.5) / 0.45;
      if (u > 0 && u < 1)
        K.gl(
          'piedra',
          A.x + (rnd(i + 3) - 0.5) * 190 * u,
          A.foot - Math.sin(u * Math.PI) * 80 * rnd(i + 5),
          5 + 6 * rnd(i + 7),
          u * 7,
          'lodo',
        );
    }
    K.clouds('arena', { w: [A.x, A.foot - 6], t0: 0.15, t1: 1.2, n: 7, W: 130, H: 10, r: 12 });
    mound(A.x, A.foot, span(t, 0.5, 0.75), t);
    K.quake(0.1, 0.7, 3);
  }),
  'dig:wait': ofPieces(2, 995, [], (t, s, A) => {
    s.a.op = 0;
    mound(A.x + Math.sin(t * Math.PI) * 6, A.foot, 1, t);
    for (let i = 0; i < 3; i++) {
      const u = (t + i / 3) % 1;
      K.pf(A.x + (i - 1) * 26, A.foot - 4 - u * 9, 6 * Math.sin(Math.PI * u), 1 - u, 'arena');
    }
  }),
  'dig:2': ofPieces(
    1.8,
    977,
    [
      [0.05, 'typeGround'],
      [0.56, 'heavyBlow'],
      [0.6, 'quake'],
    ],
    (t, s, A, D) => {
      K.dk(0.3);
      const v = soft(span(t, 0.05, 0.48)),
        b = soft(span(t, 1.05, 1.45));
      if (t < 0.52) {
        s.a.op = 0;
        mound(mix(A.x, D.x, v), mix(A.foot, D.foot, v), 1, t);
        for (let i = 1; i < 8; i++) {
          const w = v - i * 0.09;
          if (w > 0)
            K.gl('piedra', mix(A.x, D.x, w), mix(A.foot, D.foot, w) - 3, 9 - i * 0.8, i, 'lodo');
        }
        K.quake(0.05, 0.5, 2.5);
      } else {
        go(s, 1 - b, 0, 20);
        s.a.op = span(t, 0.52, 0.56);
        s.a.y += 100 * (1 - out(span(t, 0.52, 0.66))) - 60 * Math.sin(Math.PI * span(t, 0.52, 1.1));
      }
      K.hit(0.56, 'lodo', {
        a: -1.57,
        open: 1.8,
        R: 135,
        n: 38,
        size: 13,
        star: 54,
        ring: 60,
        shake: 9,
      });
      K.shots('piedra', 'lodo', {
        w: [D.x, D.foot],
        to: [D.x, D.foot - 20],
        n: 10,
        t0: 0.56,
        gap: 0.01,
        fl: 0.6,
        spr: 200,
        arc: 120,
        r: 9,
        spin: 7,
        pop: 0,
      });
      K.cracks('lodo', 0.56, 1.5);
      s.d.y -= 38 * Math.sin(Math.PI * span(t, 0.56, 1));
    },
  ),
  'dig:fail': ofPieces(1.1, 1238, [[0.2, 'typeGround']], (t, s, A) => {
    s.a.op = span(t, 0.15, 0.22);
    s.a.y += 90 * (1 - out(span(t, 0.15, 0.4)));
    mound(A.x, A.foot, 1 - span(t, 0.3, 0.7), t);
    K.burst(0.2, A.x, A.foot - 4, { n: 12, R: 56, size: 9, ang: -1.57, open: 2.2, p: 'lodo' });
    K.sway(0.45, 0.85, 3, 40);
  }),
  'sand-tomb:n': ofPieces(
    1.1,
    8013,
    [
      [0, 'typeGround'],
      [0.35, 'damage'],
    ],
    (_t, s) => {
      K.dk(0.15);
      K.tornado('arena', { t0: -0.3, t1: 1, R0: 66, R1: 26, h: 0.75, n: 56, r: 5.5, turns: 2.4 });
      s.d.y += 14 * K.env(0.1, 0.95);
      K.blink(0.35, 0.85, 3);
    },
  ),
  'sand-tomb:free': trapFree,
} as Record<string, OwnMove>;
