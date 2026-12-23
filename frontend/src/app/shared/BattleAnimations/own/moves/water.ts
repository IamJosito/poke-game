import { Frame, OwnMove } from '../frame';
import { go } from '../kit';
import { cl, inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { trapFree } from './trap-free';

/** The water moves over whoever is under it; [k] how much is seen */
const ripple = (s: Frame, x: number, y: number, k = 1): void => {
  for (let i = 0; i < 3; i++)
    s.back.ring.push([
      x,
      y - 4,
      26 + i * 18 + ((s.t * 18) % 18),
      0.26,
      0.75 * k * (1 - i * 0.22),
      'agua',
    ]);
};

const MOVES: Record<string, OwnMove> = {
  'aqua-jet': ofPieces(
    1.5,
    248,
    [
      [0.1, 'typeWater'],
      [0.5, 'blow'],
    ],
    (t, _s, _A, _D, z) => {
      K.dk(0.3);
      K.run(0.14, 0.5, 0.95, 1.25, { arc: 4, e: inn, back: 10 });
      K.ghosts(0.2, 0.55, 3, 20, 'agua');
      if (t > 0.12 && t < 0.56) {
        const [x, y, h] = K.pos('A');
        for (let i = 0; i < 26; i++) {
          const v = i / 25;
          K.F(
            x + z * (h * 0.5 - v * 130),
            y + (rnd(i + Math.floor(t * 30)) - 0.5) * h * Math.sqrt(v) * 0.9,
            14 * (1 - v * 0.7),
            v,
            'agua',
          );
        }
      }
      K.hit(0.5, 'agua', { open: 2, R: 95, n: 20 });
    },
  ),
  'aqua-ring': ofPieces(
    2,
    416,
    [
      [0.1, 'typeWater'],
      [1.1, 'healing'],
    ],
    () => {
      K.dk(0.35);
      for (const [i, y] of [30, 0, -30].entries())
        K.orbit(null, 'agua', {
          n: 14,
          R: 58 - i * 6,
          sq: 0.28,
          spd: i % 2 ? -4 : 4,
          r: 6,
          dy: y,
          t0: 0.1 + i * 0.18,
        });
      K.rise('burbuja', 'agua', { n: 8, r: 6, t0: 0.5 });
      K.heal(1.1, 1.95);
    },
  ),
  'aqua-tail': ofPieces(
    1.7,
    553,
    [
      [0.1, 'typeWater'],
      [0.64, 'blow'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.35);
      K.run(0.12, 0.4, 1.05, 1.4, { arc: 26 });
      K.spin(0.36, 0.72, 1);
      const p = span(t, 0.46, 0.66);
      for (let j = 0; j < 26; j++) {
        const v = j / 25,
          q = 2.6 - v * 4.2,
          g = cl((t - 0.46 - v * 0.2) / 0.4);
        if (v <= p && g < 1)
          K.F(
            D.x - z * 20 + z * Math.cos(q) * (74 + g * 12),
            D.y + 12 + Math.sin(q) * 52,
            (7 + 12 * Math.sin(Math.PI * v)) * (1 - g),
            g,
            'agua',
          );
      }
      K.hit(0.64, 'agua', { R: 90, n: 22, star: 0, ring: 84 });
      K.rain('gota', 'agua', { t0: 0.7, t1: 1.1, n: 10, r: 6, h: 60 });
    },
  ),
  brine: ofPieces(
    1.7,
    566,
    [
      [0.1, 'typeWater'],
      [0.8, 'impact'],
    ],
    () => {
      K.dk(0.4);
      K.jet('agua', { t0: 0.2, t1: 0.85, r1: 13, spr: 50, arc: 50, n: 34 });
      for (const i of [0, 1, 2])
        K.shots('gema', 'hielo', {
          n: 5,
          t0: 0.3 + i * 0.16,
          gap: 0.03,
          fl: 0.4,
          arc: 60,
          r: 5,
          spr: 90,
          spin: 8,
          pop: 0.6,
        });
      K.hit(0.8, 'agua', { star: 0, R: 80 });
      K.tint('D', 'hielo', 0.4, 0.8, 1.5, 3);
    },
  ),
  'bubble-beam': ofPieces(
    1.8,
    889,
    [
      [0.1, 'typeWater'],
      [0.65, 'volley'],
      [0.79, 'volley'],
    ],
    () => {
      K.dk(0.35);
      K.shots('burbuja', 'agua', {
        n: 22,
        t0: 0.15,
        gap: 0.045,
        fl: 0.5,
        r: 9,
        arc: 26,
        spr: 80,
        pop: 0.8,
      });
      K.shots('burbuja', 'agua', { n: 9, t0: 0.22, gap: 0.1, fl: 0.46, r: 15, arc: -20, spr: 60 });
    },
  ),
  crabhammer: ofPieces(
    1.7,
    995,
    [
      [0.1, 'typeWater'],
      [0.58, 'punch'],
    ],
    () => {
      K.dk(0.42);
      K.run(0.1, 0.4, 1.05, 1.4, { arc: 40 });
      K.strike('mano', 'rojo', 0.34, 0.58, { r: 34, q: -1.57, dist: 120, face: 1.2 });
      K.hit(0.58, 'agua', { R: 110, n: 30, size: 14, ring: 90, flash: 0.4, shake: 8 });
      K.spikes('gota', 'agua', { t0: 0.6, n: 9, h: 26, W: 150, len: 0.5 });
      K.cracks('agua', 0.58, 1.3);
    },
  ),
  dive: ofPieces(
    2.1,
    946,
    [
      [0.1, 'typeWater'],
      [1, 'explosion'],
    ],
    (t, s, A, D) => {
      K.dk(0.4);
      const g = span(t, 0.15, 0.4),
        b = span(t, 0.85, 1.02),
        k = soft(span(t, 1.4, 1.75));
      if (t < 0.85) {
        s.a.y = 130 * inn(g);
        s.a.op = 1 - g;
      } else {
        go(s, 1 - k, 0, 10);
        s.a.op = 1;
        s.a.y -= 95 * Math.sin(Math.PI * cl((t - 0.9) / 0.55)) - 60 * (1 - b);
      }
      const e = K.env(0.1, 1.5);
      if (e)
        for (const [X, Y, T] of [
          [A.x, A.foot, 0],
          [D.x, D.foot, 0.7],
        ])
          if (t > T)
            for (let i = 0; i < 3; i++)
              s.back.ring.push([X, Y - 4, 30 + i * 18 + ((t * 40) % 18), 0.26, e * 0.8, 'agua']);
      for (let i = 0; i < 9; i++) {
        const u = (t - 0.4 - i * 0.045) / 0.4;
        if (u > 0 && u < 1)
          K.gl(
            'burbuja',
            mix(A.x, D.x, i / 8),
            mix(A.foot, D.foot, i / 8) - u * 26,
            6,
            0,
            'agua',
            1 - u,
          );
      }
      K.hit(1, 'agua', { a: -1.57, open: 1.6, R: 130, n: 30, size: 14, star: 40 });
    },
  ),
  'hydro-pump': ofPieces(
    2,
    1269,
    [
      [0, 'charge'],
      [0.42, 'typeWater'],
      [0.56, 'impact'],
      [1.3, 'impact'],
    ],
    () => {
      K.dk(0.5);
      K.gather('agua', 0.05, 0.4, { w: 'M', R: 60 });
      K.beam('agua', 0.42, 1.4, { w: 21, amp: 3, over: 60 });
      K.jet('agua', { t0: 0.42, t1: 1.3, r0: 9, r1: 26, spr: 60, n: 50 });
      K.quake(0.5, 1.4, 5);
      K.hit(0.56, 'agua', { R: 120, n: 26, flash: 0.4, ring: 100, star: 0 });
      K.hit(1.3, 'agua', { R: 100, n: 20, star: 0, push: 18 });
    },
  ),
  'life-dew': ofPieces(
    1.9,
    1344,
    [
      [0.1, 'typeWater'],
      [0.8, 'healing'],
    ],
    (t, s, A) => {
      K.dk(0.35);
      const u = inn(span(t, 0.1, 0.62));
      if (t < 0.62) K.gl('gota', A.x, mix(-10, A.y - 40, u), 20, 0, 'agua');
      K.lz([A.x, 60 * (s.h / 238)], 'agua', 90, K.env(0.1, 0.7));
      K.rings('agua', { t0: 0.62, n: 3, R1: 80, dy: -20 });
      K.sparks(0.62, A.x, A.y - 30, { n: 22, R: 80, c: 'agua' });
      K.heal(0.8, 1.85, 'A', 'agua');
    },
  ),
  liquidation: ofPieces(
    1.7,
    1574,
    [
      [0.1, 'typeWater'],
      [0.52, 'punch'],
    ],
    (t) => {
      K.dk(0.4);
      K.run(0.1, 0.5, 1, 1.35, { e: inn, back: 14 });
      K.aura('agua', { t1: 0.6, h: 1.1, size: 14 });
      K.strike('cabeza', 'agua', 0.3, 0.52, { r: 34, dist: 90 });
      K.hit(0.52, 'agua', { R: 120, n: 30, open: 1.6, ring: 0, flash: 0.3 });
      [0.56, 0.66, 0.76].forEach((T, i) => {
        const h = (t - T) / 0.3;
        if (h > 0 && h < 1) K.lz('D', 'agua', 120, 1 - h);
      });
      K.rings('agua', { w: 'D', t0: 0.56, n: 3, gap: 0.1, R1: 95, sq: 0.5 });
    },
  ),
  'muddy-water': ofPieces(
    2,
    1711,
    [
      [0.1, 'typeWater'],
      [0.95, 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.35);
      const far = Math.abs(D.x - A.x) / 252,
        u = span(t, 0.2, 1.05),
        e = K.env(0.2, 1.7);
      for (let i = 0; i < 40; i++) {
        const v = i / 40,
          x = A.x + z * (u * 330 - v * 170) * far,
          k = Math.sin(Math.PI * cl(1 - v * 1.1));
        if (e)
          K.F(
            x,
            mix(A.foot, D.foot, cl(((x - A.x) * z) / 252 / far)) - k * 62 * e * rnd(i + 2),
            (10 + 12 * k) * e,
            0.2 + v * 0.4,
            i % 3 ? 'lodo' : 'agua',
            i % 4 === 0 ? 1 : 0,
          );
      }
      K.hit(0.95, 'lodo', { R: 90, n: 20, star: 0 });
      K.tint('D', 'lodo', 0.5, 1, 1.9);
    },
  ),
  'rain-dance': ofPieces(2.3, 1817, [[0.1, 'typeWater']], (t, s) => {
    K.dk(0.55);
    K.hop(0.1, 0.32);
    K.hop(0.36, 0.58);
    K.lean(0.1, 0.34, 0.3);
    K.lean(0.36, 0.6, -0.3);
    for (let i = 0; i < 9; i++) {
      const u = out(span(t, 0.3 + i * 0.04, 0.8 + i * 0.04));
      if (u)
        K.pf(
          (i * s.w) / 8,
          mix(-40, 14 + (i % 3) * 9, u),
          34,
          u * (1 - span(t, 2, 2.3)),
          'oscuro',
          1,
        );
    }
    K.rain(null, 'agua', {
      w: 'all',
      n: 110,
      t0: 0.7,
      t1: 2,
      r: 1.7,
      fl: 0.3,
      slant: 50,
      pop: 0.5,
    });
    K.wash('agua', 0.14, 0.7, 2.2);
  }),
  'razor-shell': ofPieces(
    1.6,
    1985,
    [
      [0.1, 'typeWater'],
      [0.42, 'cut'],
      [0.56, 'cut'],
    ],
    () => {
      K.dk(0.35);
      K.run(0.1, 0.36, 0.95, 1.3);
      K.cuts('agua', { t0: 0.42, L: 70, w: 18, q: 0.75, c: 30 });
      K.cuts('oro', { t0: 0.56, L: 60, w: 12, q: 2.2, c: 24 });
      K.hit(0.5, 'agua', { star: 0, R: 80 });
      K.shots('escudo', 'arena', { n: 1, t0: 0.1, fl: 0.32, r: 13, spin: 14, arc: 30, pop: 0 });
    },
  ),
  soak: ofPieces(1.9, 1905, [[0.1, 'typeWater']], (t, _s, _A, D) => {
    K.dk(0.35);
    const u = soft(span(t, 0.15, 0.7));
    if (t < 0.72) {
      K.gl('nube', D.x, mix(-20, 26, u), 26, 0, 'agua');
    } else if (t < 1.6) K.gl('nube', D.x, 26, 26 * (1 - span(t, 1.4, 1.6)), 0, 'agua');
    K.rain('gota', 'agua', { n: 30, t0: 0.6, t1: 1.4, r: 6, W: 80, slant: 0, h: 70, fl: 0.24 });
    K.tint('D', 'agua', 0.6, 0.8, 1.85);
    K.sway(1, 1.6, 2, 40, 'D');
  }),
  surf: ofPieces(
    2.2,
    2042,
    [
      [0.1, 'typeWater'],
      [1.1, 'impact'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.4);
      const far = Math.abs(D.x - A.x) / 252,
        tall = s.h / 238,
        u = soft(span(t, 0.15, 1.15)),
        e = K.env(0.1, 1.95, 0.2, 0.4);
      s.a.y -= 34 * e * Math.sin(Math.PI * cl(u));
      if (e) {
        K.water(mix(250, 176, Math.sin(Math.PI * cl(u * 0.9))) * tall, 'agua', e, 7);
        for (let i = 0; i < 16; i++) {
          const v = i / 15,
            x = A.x + z * (u * 330 - 40 - v * 170) * far,
            y0 = (226 - u * 80) * tall,
            H = 112 * Math.sin(Math.PI * (1 - v) * 0.62) ** 1.4 * e;
          for (let j = 0; j < 5; j++)
            K.F(
              x + z * (j / 4) ** 3 * 34 * (1 - v),
              y0 - (H * j) / 4 + (j === 4 ? Math.sin(t * 20 + i) * 3 : 0),
              19 * (1 - v * 0.35) * e,
              0.1 + v * 0.3,
              'agua',
              j < 2 ? 1 : 0,
            );
          if (i < 9) K.F(x + z * 40 * (1 - v), y0 - H - 3, 7 * e, 0.1, 'viento');
        }
        for (let i = 0; i < 12; i++)
          K.gl(
            'burbuja',
            A.x + z * (u * 330 - 30 - i * 11) * far,
            (110 + rnd(i) * 40 - u * 30) * tall,
            5 * e,
            0,
            'agua',
          );
      }
      K.hit(1.1, 'agua', { R: 120, n: 26, star: 0, shake: 7 });
    },
  ),
  'water-gun': ofPieces(
    1.3,
    2334,
    [
      [0.1, 'typeWater'],
      [0.5, 'impact'],
    ],
    () => {
      K.dk(0.25);
      K.jet('agua', { t0: 0.16, t1: 0.7, r0: 4, r1: 9, spr: 10, n: 30, life: 0.45, arc: 12 });
      K.hit(0.5, 'agua', { star: 0, ring: 40, R: 55, n: 12, size: 7 });
    },
  ),
  'water-pulse': ofPieces(
    1.8,
    2533,
    [
      [0.05, 'typeWater'],
      [0.8, 'impact'],
    ],
    () => {
      K.dk(0.45);
      K.gather('agua', 0.05, 0.4, { w: 'M', R: 50 });
      K.ball('agua', 0.42, 0.8, { r: 19, k: 'burbuja', e: soft });
      K.waves('agua', { t0: 0.45, n: 4, gap: 0.1, r0: 18, r1: 56 });
      K.rings('agua', { w: 'D', t0: 0.8, n: 4, gap: 0.13, R1: 100 });
      K.hit(0.8, 'agua', { star: 0, ring: 0, R: 70 });
      K.icon('espiral', 'agua', 1.1, 1.75, { r: 13, dy: -52, spin: 6 });
    },
  ),
  waterfall: ofPieces(
    1.9,
    2608,
    [
      [0.1, 'typeWater'],
      [0.78, 'heavyBlow'],
    ],
    (t, s, _A, D) => {
      K.dk(0.4);
      K.run(0.1, 0.4, 1.35, 1.7, { gap: 20 });
      s.a.y += 66 * K.env(0.35, 0.75, 0.2, 0.2);
      s.a.y -= 80 * Math.sin(Math.PI * span(t, 0.75, 1.35));
      const e = K.env(0.4, 1.4);
      if (e)
        for (let i = 0; i < 50; i++) {
          const v = (t * 2.4 + rnd(i)) % 1;
          K.F(
            D.x + (rnd(i + 9) - 0.5) * 64,
            D.foot - v * 175,
            12 * e * (1 - v * 0.5),
            v * 0.5,
            'agua',
            i % 2,
          );
        }
      K.hit(0.78, 'agua', { a: -1.57, open: 1.2, R: 140, n: 30, star: 50 });
      s.d.y -= 26 * Math.sin(Math.PI * span(t, 0.8, 1.25));
    },
  ),
  'wave-crash': ofPieces(
    2.4,
    2776,
    [
      [0.05, 'typeWater'],
      [1.02, 'heavyBlow'],
    ],
    (t, s, A, D) => {
      K.dk(0.6);
      K.aura('agua', { t0: 0.05, t1: 1.05, size: 18, n: 44, h: 1.5 });
      K.size('A', 1.12, 0.2, 0.9);
      K.run(0.78, 1.02, 1.12, 1.6, { e: inn, gap: 30, back: 18 });
      K.hit(1.02, 'agua', {
        len: 0.55,
        R: 150,
        n: 46,
        size: 20,
        star: 80,
        ring: 130,
        flash: 0.6,
        shake: 10,
        push: 20,
      });
      if (t > 1 && t < 1.7)
        for (let i = 0; i < 24; i++)
          K.F(
            D.x + (i - 12) * 16 * out(span(t, 1, 1.35)),
            D.foot - 60 * Math.sin(Math.PI * span(t, 1, 1.7)) * (1 - Math.abs(i - 12) / 13),
            15 * (1 - span(t, 1.4, 1.7)),
            0.3,
            'agua',
          );
      if (t > 1.75 && t < 2.15) s.a.hit = Math.floor(t * 12) % 2 ? 0.6 : 0;
      K.sparks(1.75, A.x, A.y, { n: 14, R: 60, c: 'agua' });
    },
  ),
  whirlpool: ofPieces(
    2.1,
    2882,
    [
      [0.1, 'typeWater'],
      [0.6, 'typeWater'],
      [0.9, 'impact'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.45);
      K.ball('agua', 0.2, 0.5, { r: 13, arc: 40, k: 'espiral' });
      const e = K.env(0.5, 1.95, 0.3, 0.3);
      if (e)
        for (let i = 0; i < 70; i++) {
          const v = i / 70,
            q = v * TAU * 2.6 - z * t * 11,
            R = 14 + 72 * v,
            Z = Math.sin(q);
          K.F(
            D.x + Math.cos(q) * R,
            D.foot - 8 + Z * R * 0.34 - v * 26,
            (5 + 6 * v) * e,
            0.1 + 0.4 * (1 - v),
            'agua',
            Z < 0 ? 1 : 0,
          );
        }
      if (t > 0.55 && t < 1.8) {
        s.d.rot = Math.sin(t * 9) * 0.22;
        s.d.y += 9 * e;
        s.d.hit = Math.floor(t * 9) % 2 ? 0.3 : 0;
      }
      K.lz('D', 'agua', 130, e);
    },
  ),
  withdraw: ofPieces(1.6, 2988, [[0.1, 'typeWater']], () => {
    K.dk(0.3);
    K.size('A', 0.78, 0.2, 1.4);
    for (const q of [0, 1, 2])
      K.icon('escudo', q % 2 ? 'agua' : 'metal', 0.25 + q * 0.1, 1.5, {
        w: 'A',
        r: 44 - q * 9,
        dy: 6,
      });
    K.rings('agua', { t0: 0.5, n: 2, R0: 90, R1: 30 });
    K.hit(0.6, 'metal', { w: 'A', n: 0, star: 0, ring: 70, shake: 2, sp: 12 });
  }),
  'dive:1': ofPieces(
    1.2,
    186,
    [
      [0.1, 'jump'],
      [0.36, 'typeWater'],
    ],
    (t, s, A, _D, z) => {
      K.dk(0.25);
      K.hop(0.05, 0.3, 20);
      const g = inn(span(t, 0.28, 0.55));
      s.a.y += 130 * g;
      s.a.op = 1 - span(t, 0.42, 0.55);
      s.a.rot = z * 0.5 * g;
      K.burst(0.36, A.x, A.foot - 4, {
        n: 22,
        R: 90,
        size: 12,
        ang: -1.57,
        open: 2,
        p: 'agua',
        lift: -30,
      });
      for (let i = 0; i < 10; i++) {
        const u = (t - 0.4 - i * 0.03) / 0.5;
        if (u > 0 && u < 1)
          K.gl(
            'gota',
            A.x + (i - 4.5) * 18 * u * 1.6,
            A.foot - 70 * Math.sin(u * Math.PI),
            6,
            0,
            'agua',
          );
      }
      ripple(s, A.x, A.foot, span(t, 0.34, 0.5));
      for (let i = 0; i < 3; i++)
        K.gl(
          'burbuja',
          A.x + (i - 1) * 16,
          A.foot - 8 - ((t * 26 + i * 9) % 26),
          4 * span(t, 0.8, 1.1),
          0,
          'agua',
        );
    },
  ),
  'dive:wait': ofPieces(2, 478, [], (t, s, A) => {
    s.a.op = 0;
    ripple(s, A.x, A.foot);
    for (let i = 0; i < 3; i++) {
      const u = (t * 0.5 + i / 3) % 1;
      K.gl(
        'burbuja',
        A.x + (i - 1) * 16,
        A.foot - 6 - u * 30,
        5 * Math.sin(Math.PI * u),
        0,
        'agua',
      );
    }
  }),
  'dive:2': ofPieces(
    1.8,
    460,
    [
      [0.05, 'typeWater'],
      [0.56, 'explosion'],
    ],
    (t, s, A, D) => {
      K.dk(0.35);
      const v = soft(span(t, 0.05, 0.45)),
        k = soft(span(t, 1.05, 1.45));
      if (t < 0.5) {
        s.a.op = 0;
        const x = mix(A.x, D.x, v),
          y = mix(A.foot, D.foot, v);
        ripple(s, x, y);
        for (let i = 0; i < 7; i++) {
          const w = Math.max(0, v - i * 0.06);
          K.gl(
            'burbuja',
            mix(A.x, D.x, w),
            mix(A.foot, D.foot, w) - 8 - i * 2,
            6 - i * 0.5,
            0,
            'agua',
            v > 0 ? 1 : 0,
          );
        }
      } else {
        go(s, 1 - k, 0, 10);
        s.a.op = span(t, 0.5, 0.54);
        s.a.y += 90 * (1 - out(span(t, 0.5, 0.64))) - 95 * Math.sin(Math.PI * span(t, 0.5, 1.1));
        ripple(s, D.x, D.foot, 1 - span(t, 0.9, 1.3));
      }
      K.hit(0.56, 'agua', {
        open: 1.6,
        a: -1.57,
        R: 135,
        n: 34,
        size: 14,
        star: 52,
        ring: 80,
        shake: 7,
      });
      s.d.y -= 26 * Math.sin(Math.PI * span(t, 0.56, 1));
      K.rain('gota', 'agua', { t0: 0.8, t1: 1.2, n: 14, r: 6, h: 60, W: 150, slant: 0 });
    },
  ),
  'dive:fail': ofPieces(1.1, 721, [[0.15, 'typeWater']], (t, s, A) => {
    s.a.op = span(t, 0.12, 0.2);
    s.a.y += 90 * (1 - out(span(t, 0.12, 0.32))) - 24 * Math.sin(Math.PI * span(t, 0.2, 0.55));
    ripple(s, A.x, A.foot, 1 - span(t, 0.4, 0.8));
    K.burst(0.16, A.x, A.foot - 4, { n: 14, R: 60, size: 9, ang: -1.57, open: 2.2, p: 'agua' });
    K.rain('gota', 'agua', { w: 'A', t0: 0.5, t1: 0.75, n: 6, r: 5, h: 0, slant: 0, W: 70 });
  }),
  'whirlpool:n': ofPieces(
    1.1,
    7876,
    [
      [0, 'typeWater'],
      [0.35, 'damage'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.2);
      const e = K.env(0.02, 1, 0.15, 0.2);
      for (let i = 0; i < 60; i++) {
        const v = i / 60,
          q = v * TAU * 2.4 - z * t * 12,
          R = 14 + 66 * v,
          Z = Math.sin(q);
        K.F(
          D.x + Math.cos(q) * R,
          D.foot - 8 + Z * R * 0.34 - v * 24,
          (5 + 5 * v) * e,
          0.1 + 0.4 * (1 - v),
          'agua',
          Z < 0 ? 1 : 0,
        );
      }
      s.d.rot = Math.sin(t * 11) * 0.16 * e;
      K.blink(0.35, 0.85, 3);
    },
  ),
  'whirlpool:free': trapFree,
};

export default MOVES;
