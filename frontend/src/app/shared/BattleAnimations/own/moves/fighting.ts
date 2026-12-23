import { OwnMove } from '../frame';
import { go } from '../kit';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';

type Point = [x: number, y: number];

const MOVES: Record<string, OwnMove> = {
  'aura-sphere': ofPieces(
    1.9,
    341,
    [
      [0.05, 'typeFighting'],
      [0.92, 'impact'],
    ],
    () => {
      K.dk(0.5);
      K.gather('aural', 0.05, 0.5, { w: 'M', R: 80 });
      K.orbit(null, 'aural', { w: 'M', n: 6, R: 30, sq: 0.7, spd: 12, r: 5, t0: 0.1, t1: 0.6 });
      K.ball('aural', 0.58, 0.92, { r: 23, grow: 0.45, e: soft, tail: 9 });
      K.hit(0.92, 'aural', { R: 110, n: 26, ring: 100, star: 50, flash: 0.35, shake: 7 });
      K.rings('aural', { w: 'D', t0: 0.98, n: 2, sq: 0.3, R1: 110 });
    },
  ),
  'axe-kick': ofPieces(
    1.9,
    385,
    [
      [0.1, 'typeFighting'],
      [0.56, 'cut'],
      [0.74, 'quake'],
    ],
    () => {
      K.dk(0.45);
      K.run(0.12, 0.4, 1.15, 1.55, { arc: 70 });
      K.strike('pie', 'lucha', 0.5, 0.74, { r: 30, q: -1.57, dist: 130, face: 0.3 });
      K.cuts('lucha', { t0: 0.56, q: 1.5, L: 86, w: 20, c: 14 });
      K.hit(0.74, 'lucha', { R: 100, n: 20, star: 68, ring: 90, flash: 0.45, shake: 9 });
      K.cracks('roca', 0.75, 1.6, { L: 120 });
    },
  ),
  'brick-break': ofPieces(
    1.7,
    615,
    [
      [0.1, 'typeFighting'],
      [0.6, 'punch'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.35);
      K.run(0.1, 0.38, 1.05, 1.4, { arc: 30 });
      const e = 1 - span(t, 0.6, 0.62);
      if (e)
        for (let i = 0; i < 6; i++)
          K.gl('carta', D.x - z * 34, D.y - 34 + i * 14, 11, 1.57, 'lodo');
      K.strike('palma', 'lucha', 0.36, 0.6, { r: 26, q: -1.2, dist: 100, face: 1.6 });
      K.hit(0.6, 'lucha', { R: 80, star: 54, shake: 7, n: 10 });
      K.shots('piedra', 'lodo', {
        w: 'D',
        n: 14,
        t0: 0.61,
        gap: 0.004,
        fl: 0.5,
        spr: 190,
        arc: 60,
        r: 8,
        spin: 9,
        pop: 0,
      });
    },
  ),
  'bulk-up': ofPieces(1.9, 628, [[0.1, 'typeFighting']], () => {
    K.dk(0.35);
    K.size('A', 1.18, 0.25, 1.7);
    [0.3, 0.7, 1.1].forEach((T) => {
      K.rings('lucha', { t0: T, n: 1, R1: 90, len: 0.4 });
      K.quake(T, T + 0.2, 3);
    });
    K.aura('lucha', { t0: 0.2, t1: 1.8, size: 15 });
    K.tint('A', 'lucha', 0.4, 0.3, 1.7);
    K.icon('flecha', 'lucha', 1.1, 1.8, { w: 'A', dy: -78, r: 15 });
  }),
  'close-combat': ofPieces(
    2.3,
    920,
    [
      [0.1, 'typeFighting'],
      [0.4, 'volley'],
      [0.6, 'volley'],
      [1, 'volley'],
      [1.2, 'volley'],
      [1.4, 'volley'],
      [1.6, 'heavyBlow'],
    ],
    () => {
      K.dk(0.5);
      K.run(0.1, 0.32, 1.7, 2.05, { gap: 58 });
      for (let i = 0; i < 11; i++) {
        const T = 0.4 + i * 0.1,
          q = (rnd(i) - 0.5) * 2.2;
        K.strike(i % 3 === 2 ? 'pie' : 'puno', i % 2 ? 'lucha' : 'rojo', T - 0.09, T, {
          r: 19,
          q: (K.pos('D')[0] > K.pos('A')[0] ? Math.PI : 0) + q,
          dist: 60,
          hold: 0.04,
          dx: (rnd(i + 3) - 0.5) * 56,
          dy: (rnd(i + 5) - 0.5) * 60,
          tail: 0,
        });
        K.hit(T, 'lucha', {
          w: [K.pos('D')[0] + (rnd(i + 3) - 0.5) * 56, K.pos('D')[1] + (rnd(i + 5) - 0.5) * 60],
          n: 3,
          star: 28,
          ring: 34,
          sp: 5,
          shake: 5,
          len: 0.22,
        });
      }
      K.blink(0.4, 1.5, 6);
      K.strike('puno', 'rojo', 1.46, 1.6, { r: 34, dist: 80 });
      K.hit(1.6, 'rojo', { R: 130, n: 28, star: 80, ring: 120, flash: 0.5, shake: 10, push: 20 });
    },
  ),
  counter: ofPieces(
    1.8,
    902,
    [
      [0.1, 'typeFighting'],
      [0.3, 'punch'],
      [0.88, 'heavyBlow'],
    ],
    () => {
      K.dk(0.4);
      K.strike('bola', 'rojo', 0.12, 0.3, { r: 0 });
      K.hit(0.3, 'rojo', { w: 'A', n: 6, star: 36, ring: 40, shake: 3 });
      K.tint('A', 'rojo', 0.55, 0.32, 0.8);
      K.lean(0.3, 0.55, -0.25);
      K.run(0.62, 0.82, 1.25, 1.6, { e: inn, arc: 4 });
      K.strike('puno', 'rojo', 0.72, 0.88, { r: 32, dist: 80 });
      K.hit(0.88, 'rojo', { R: 120, n: 26, star: 74, ring: 100, flash: 0.4, shake: 9, push: 18 });
    },
  ),
  'cross-chop': ofPieces(
    1.8,
    1132,
    [
      [0.1, 'typeFighting'],
      [0.58, 'cut'],
    ],
    () => {
      K.dk(0.45);
      K.run(0.12, 0.42, 1.1, 1.45, { arc: 34 });
      K.strike('palma', 'lucha', 0.38, 0.56, { r: 24, q: -2.4, dist: 90, dx: -14 });
      K.strike('palma', 'lucha', 0.38, 0.56, { r: 24, q: -0.7, dist: 90, dx: 14 });
      K.cuts('lucha', { t0: 0.54, n: 2, gap: 0, q: 0.8, dq: 1.55, L: 78, w: 22, c: 6, len: 0.42 });
      K.hit(0.58, 'lucha', { R: 100, star: 60, ring: 90, flash: 0.4, shake: 8 });
    },
  ),
  detect: ofPieces(1.6, 1145, [[0.1, 'typeFighting']], (_t, _s, A) => {
    K.dk(0.55);
    const e = K.env(0.15, 1, 0.08, 0.3);
    K.gl('ojo', A.x, A.y - 76, 24 * e, 0, 'aural');
    K.ln(
      [
        [A.x - 80 * e, A.y - 76],
        [A.x + 80 * e, A.y - 76],
      ],
      2,
      'luz',
      e,
    );
    K.flash(0.2, 0.25);
    K.rings('aural', { t0: 0.25, n: 2, R1: 110, len: 0.6 });
    K.ghosts(0.6, 1.3, 3, 24, 'aural');
    K.sway(0.6, 1.3, 14, 16);
  }),
  'double-kick': ofPieces(
    1.6,
    1437,
    [
      [0.1, 'typeFighting'],
      [0.44, 'punch'],
      [0.74, 'punch'],
    ],
    () => {
      K.dk(0.25);
      K.run(0.1, 0.34, 1, 1.35, { arc: 20 });
      K.strike('pie', 'lucha', 0.3, 0.44, { r: 20, dist: 60, dy: 14, face: -0.3 });
      K.hit(0.44, 'lucha', { n: 4, star: 34, ring: 40 });
      K.hop(0.5, 0.7, 18);
      K.strike('pie', 'lucha', 0.6, 0.74, { r: 24, dist: 70, dy: -16, face: -0.7 });
      K.hit(0.74, 'lucha', { n: 8, star: 46, ring: 56 });
    },
  ),
  'drain-punch': ofPieces(
    1.9,
    1574,
    [
      [0.1, 'typeFighting'],
      [0.52, 'punch'],
      [1.15, 'healing'],
    ],
    () => {
      K.dk(0.45);
      K.run(0.14, 0.4, 1.25, 1.6, { gap: 76 });
      K.strike('puno', 'cura', 0.32, 0.52, { r: 27, dist: 90, hold: 0.3 });
      K.hit(0.52, 'cura', { R: 80, star: 50, shake: 6 });
      K.drain('cura', { n: 14, t0: 0.65, t1: 1.05, r: 8, arc: 30 });
      K.heal(1.15, 1.85);
    },
  ),
  'dynamic-punch': ofPieces(
    2,
    1773,
    [
      [0.05, 'typeFighting'],
      [0.88, 'heavyBlow'],
    ],
    () => {
      K.dk(0.55);
      K.gather('rojo', 0.05, 0.6, { R: 100 });
      K.size('A', 1.12, 0.1, 0.7);
      K.run(0.6, 0.8, 1.35, 1.7, { gap: 76, e: inn, back: 14 });
      K.strike('puno', 'rojo', 0.7, 0.88, { r: 40, dist: 110, hold: 0.26 });
      K.hit(0.88, 'lucha', {
        len: 0.55,
        R: 140,
        n: 40,
        size: 16,
        star: 84,
        ring: 130,
        flash: 0.6,
        shake: 11,
        push: 20,
      });
      K.orbit('estrella', 'oro', {
        w: 'D',
        n: 5,
        R: 48,
        dy: -46,
        r: 9,
        t0: 1.15,
        t1: 1.95,
        sq: 0.28,
      });
    },
  ),
  'final-gambit': ofPieces(
    2.3,
    1879,
    [
      [0.05, 'typeFighting'],
      [1.2, 'explosion'],
    ],
    (t, s) => {
      K.dk(0.7);
      K.aura('rojo', { t0: 0.05, t1: 0.95, size: 16, n: 40, h: 1.6 });
      K.tint('A', 'luz', 0.9, 0.4, 1);
      K.drain('rojo', { from: 'A', to: 'D', n: 20, t0: 0.6, t1: 0.9, r: 13, arc: 30 });
      if (t > 0.95) s.a.op = 0.35 + 0.65 * span(t, 1.9, 2.25);
      K.hit(1.2, 'rojo', {
        len: 0.6,
        R: 150,
        n: 40,
        size: 18,
        star: 90,
        ring: 150,
        flash: 0.7,
        shake: 11,
      });
      K.lean(1, 2.2, -0.3);
    },
  ),
  'focus-punch': ofPieces(
    2.6,
    1985,
    [
      [0.05, 'typeFighting'],
      [1.5, 'quake'],
    ],
    () => {
      K.dk(0.8, 2.5);
      K.gather('lucha', 0.05, 1.1, { R: 130, n: 34, r: 4 });
      K.rings('lucha', { t0: 0.2, n: 4, gap: 0.22, R0: 110, R1: 20 });
      K.aura('lucha', { t0: 0.5, t1: 1.35, size: 16, n: 36 });
      K.icon('diana', 'rojo', 0.5, 1.45, { r: 26, spin: 1.5 });
      K.run(1.25, 1.42, 1.95, 2.3, { gap: 74, e: inn, back: 0 });
      K.strike('puno', 'rojo', 1.34, 1.5, { r: 46, dist: 130, hold: 0.3 });
      K.hit(1.5, 'rojo', {
        len: 0.6,
        R: 170,
        n: 50,
        size: 19,
        star: 100,
        ring: 170,
        flash: 0.8,
        shake: 13,
        push: 26,
        open: 2.4,
      });
      K.cracks('roca', 1.5, 2.4, { L: 150, n: 8 });
    },
  ),
  'hammer-arm': ofPieces(
    1.9,
    2091,
    [
      [0.1, 'typeFighting'],
      [0.76, 'quake'],
    ],
    () => {
      K.dk(0.45);
      K.run(0.15, 0.5, 1.2, 1.6, { arc: 60 });
      K.strike('puno', 'lodo', 0.52, 0.76, { r: 36, q: -1.57, dist: 140, face: 1.57 });
      K.hit(0.76, 'lucha', { R: 110, n: 20, star: 66, ring: 0, shake: 10, flash: 0.35 });
      K.rings('lucha', { w: 'D', t0: 0.77, n: 3, gap: 0.1, sq: 0.28, dy: 46, R1: 130 });
      K.cracks('roca', 0.78, 1.6);
      K.icon('flecha', 'aural', 1.3, 1.85, { w: 'A', q: Math.PI, r: 12, dy: -72 });
    },
  ),
  'high-jump-kick': ofPieces(
    2.1,
    2352,
    [
      [0.1, 'typeFighting'],
      [0.95, 'heavyBlow'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.5);
      const u = span(t, 0.15, 0.55),
        v = inn(span(t, 0.72, 0.95)),
        b = soft(span(t, 1.35, 1.75));
      go(s, (soft(u) * 0.6 + v * 0.4) * (1 - b), 0, 40);
      s.a.y -= 120 * out(u) * (1 - v);
      s.a.rot = z * (0.5 * v * (1 - b) - 0.3 * u * (1 - v));
      if (v > 0 && t < 1.05)
        for (let i = 0; i < 16; i++) {
          const [x, y] = K.pos('A');
          K.F(x - z * i * 6, y - i * 7, 16 - i, i / 18, 'lucha');
        }
      K.hit(0.95, 'lucha', { R: 130, n: 30, star: 76, ring: 110, flash: 0.5, shake: 9, push: 18 });
      K.strike('pie', 'lucha', 0.8, 0.95, { r: 30, q: z > 0 ? -2.3 : -0.84, dist: 80, face: -0.6 });
    },
  ),
  'low-kick': ofPieces(
    1.5,
    2303,
    [
      [0.1, 'typeFighting'],
      [0.44, 'cut'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.25);
      K.run(0.1, 0.34, 0.95, 1.3, { arc: 0 });
      K.cuts('lucha', { t0: 0.38, q: 0.05, L: 74, w: 15, c: -12, at: [D.x, D.foot - 14] });
      K.hit(0.44, 'lucha', { w: [D.x, D.foot - 12], n: 6, star: 34, ring: 44 });
      s.d.rot = z * 0.9 * Math.sin(Math.PI * span(t, 0.45, 1.05));
      s.d.y -= 10 * Math.sin(Math.PI * span(t, 0.45, 0.8));
      K.clouds('arena', { t0: 0.45, t1: 1.2, n: 6, r: 9, W: 110, H: 10, w: 'D' });
    },
  ),
  'low-sweep': ofPieces(
    1.6,
    2471,
    [
      [0.1, 'typeFighting'],
      [0.5, 'blow'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.3);
      K.run(0.1, 0.36, 1, 1.35, { arc: 0 });
      K.spin(0.34, 0.7, 1);
      for (let i = 0; i < 24; i++) {
        const q = (i / 24) * TAU * 1.0 - 0.4,
          v = span(t, 0.38, 0.62),
          g = span(t, 0.5 + i * 0.008, 0.95);
        if (i / 24 < v && g < 1)
          K.F(
            D.x + Math.cos(q) * 78,
            D.foot - 10 + Math.sin(q) * 22,
            10 * (1 - g),
            g,
            'lucha',
            Math.sin(q) < 0 ? 1 : 0,
          );
      }
      K.hit(0.5, 'lucha', { w: [D.x, D.foot - 14], star: 40, ring: 0, n: 6 });
      K.blink(0.5, 1, 12);
      K.icon('flecha', 'aural', 1, 1.55, { q: Math.PI, r: 13, dy: -52 });
    },
  ),
  'mach-punch': ofPieces(
    1.2,
    2639,
    [
      [0.06, 'typeFighting'],
      [0.26, 'punch'],
    ],
    (_t, s) => {
      K.dk(0.2);
      K.ghosts(0.08, 0.34, 4, 26, 'lucha');
      K.run(0.08, 0.22, 0.75, 1.05, { e: inn, arc: 0 });
      K.strike('puno', 'lucha', 0.14, 0.26, { r: 20, dist: 130, hold: 0.08 });
      K.winds('luz', {
        n: 7,
        t0: 0.06,
        t1: 0.5,
        w: 2,
        amp: 0,
        len: 0.22,
        y0: (60 * s.h) / 238,
        y1: (190 * s.h) / 238,
      });
      K.hit(0.26, 'lucha', { n: 6, star: 44, ring: 50, shake: 5 });
    },
  ),
  'quick-guard': ofPieces(1.5, 2807, [[0.1, 'typeFighting']], (_t, _s, A, _D, z) => {
    K.dk(0.35);
    K.ghosts(0.05, 0.35, 3, 20, 'aural');
    K.hop(0.05, 0.22, 8);
    K.wall('aural', 0.12, 1.4, { k: 'flecha', rows: 2, d: 56, r: 15 });
    K.rings('aural', { t0: 0.2, n: 1, R1: 80 });
    K.sparks(0.6, A.x + z * 60, A.y, { n: 14, R: 50, c: 'aural' });
  }),
  revenge: ofPieces(
    1.9,
    2820,
    [
      [0.1, 'typeFighting'],
      [0.96, 'cut'],
    ],
    () => {
      K.dk(0.5);
      K.hit(0.12, 'oscuro', { w: 'A', n: 0, star: 24, ring: 30, shake: 2 });
      K.aura('rojo', { t0: 0.25, t1: 1.05, size: 15, n: 34 });
      K.icon('aviso', 'rojo', 0.3, 0.8, { w: 'A', r: 16, dy: -84 });
      K.run(0.7, 0.9, 1.4, 1.75, { e: inn, back: 14 });
      K.strike('puno', 'rojo', 0.8, 0.96, { r: 28, dist: 90, dy: -10 });
      K.cuts('rojo', { t0: 0.94, q: 0.3, L: 80, w: 16 });
      K.hit(0.96, 'rojo', { R: 110, n: 22, star: 64, ring: 90, shake: 8 });
    },
  ),
  reversal: ofPieces(
    1.9,
    2988,
    [
      [0.1, 'typeFighting'],
      [1.1, 'quake'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.55);
      K.sway(0.05, 0.55, 2, 50);
      K.tint('A', 'rojo', 0.5, 0.1, 0.8);
      K.run(0.55, 0.75, 1.35, 1.7, { arc: 8 });
      if (t > 0.8 && t < 1.3) {
        const q = span(t, 0.8, 1.1);
        s.d.rot = z * TAU * soft(q);
        s.d.y -= 70 * Math.sin(Math.PI * q);
      }
      K.rings('lucha', { w: 'D', t0: 0.8, n: 2, R0: 80, R1: 20 });
      K.hit(1.1, 'lucha', { R: 110, n: 24, star: 68, ring: 100, flash: 0.4, shake: 9, push: 4 });
      K.cracks('roca', 1.1, 1.75);
    },
  ),
  'seismic-toss': ofPieces(
    2.5,
    3249,
    [
      [0.1, 'typeFighting'],
      [1.55, 'quake'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.6);
      K.run(0.1, 0.35, 1.9, 2.3, { arc: 8, gap: 40 });
      const u = soft(span(t, 0.45, 0.95)),
        d = inn(span(t, 1.3, 1.55)),
        h = 190 * u * (1 - d);
      s.d.y = -h;
      s.d.rot = z * TAU * 2 * span(t, 0.5, 1.55);
      if (t < 1.6) s.a.y -= h * 0.95;
      K.gl(
        'bola',
        D.x,
        D.foot + 10,
        70 * Math.sin(Math.PI * span(t, 0.5, 1.5)),
        0,
        'aural',
        0.25,
        1,
      );
      if (d > 0 && d < 1)
        for (let i = 0; i < 14; i++)
          K.F(D.x + (rnd(i) - 0.5) * 60, D.y - h - i * 10, 14, i / 15, 'lucha');
      K.hit(1.55, 'roca', {
        len: 0.55,
        w: [D.x, D.foot - 10],
        R: 150,
        n: 34,
        size: 16,
        star: 80,
        ring: 0,
        flash: 0.5,
        shake: 12,
      });
      K.rings('roca', { w: 'D', t0: 1.56, n: 2, sq: 0.28, dy: 46, R1: 160 });
      K.cracks('roca', 1.56, 2.4, { L: 160, n: 9 });
      K.blink(1.55, 2, 0);
    },
  ),
  'storm-throw': ofPieces(
    1.9,
    3355,
    [
      [0.1, 'typeFighting'],
      [1.02, 'quake'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.4);
      K.run(0.1, 0.36, 1.35, 1.7, { gap: 44, arc: 6 });
      K.size('D', 0.86, 0.4, 0.75);
      K.rings('rojo', { w: 'D', t0: 0.4, n: 2, R0: 70, R1: 24 });
      if (t > 0.7) {
        const q = span(t, 0.72, 1.02);
        s.d.x += -z * 90 * Math.sin(Math.PI * q);
        s.d.y -= 80 * Math.sin(Math.PI * q);
        s.d.rot = -z * TAU * q;
      }
      K.winds('viento', { n: 5, t0: 0.7, t1: 1.2, w: 3, amp: 16 });
      K.hit(1.02, 'lucha', { star: 60, R: 90, ring: 80, flash: 0.5, shake: 9 });
      K.cracks('roca', 1.03, 1.7);
    },
  ),
  submission: ofPieces(
    2,
    3461,
    [
      [0.1, 'typeFighting'],
      [0.6, 'blow'],
      [0.9, 'blow'],
      [1.2, 'blow'],
    ],
    (t, s, A, _D, z) => {
      K.dk(0.4);
      K.run(0.1, 0.38, 1.4, 1.75, { gap: 26, arc: 10 });
      if (t > 0.4 && t < 1.3) {
        const q = z * TAU * 2 * span(t, 0.4, 1.3),
          r = 24;
        s.a.x += Math.cos(q) * r;
        s.a.y += Math.sin(q) * r * 0.5 - 10;
        s.a.rot = q;
        s.d.x -= Math.cos(q) * r;
        s.d.y -= Math.sin(q) * r * 0.5;
        s.d.rot = q;
      }
      K.clouds('arena', { t0: 0.4, t1: 1.5, n: 12, r: 15, W: 150, H: 30 });
      [0.6, 0.9, 1.2].forEach((T) => K.hit(T, 'lucha', { n: 4, star: 34, ring: 40, push: 0 }));
      K.sparks(1.8, A.x, A.y, { n: 12, R: 50, c: 'r' });
    },
  ),
  superpower: ofPieces(
    2.3,
    3598,
    [
      [0.1, 'typeFighting'],
      [0.3, 'quake'],
      [1.06, 'heavyBlow'],
    ],
    () => {
      K.dk(0.6);
      K.size('A', 1.22, 0.1, 0.95);
      K.aura('rojo', { t0: 0.1, t1: 1.05, size: 18, n: 44, h: 1.5 });
      K.quake(0.2, 0.9, 3);
      K.cracks('roca', 0.3, 1.2, { w: 'A', L: 90 });
      K.run(0.82, 1.02, 1.55, 1.95, { e: inn, gap: 50, back: 0 });
      K.strike('palma', 'rojo', 0.9, 1.06, { r: 38, dist: 100, hold: 0.22, dy: -14 });
      K.strike('palma', 'rojo', 0.9, 1.06, { r: 38, dist: 100, hold: 0.22, dy: 20 });
      K.hit(1.06, 'rojo', {
        len: 0.55,
        R: 150,
        n: 42,
        size: 18,
        star: 88,
        ring: 140,
        flash: 0.6,
        shake: 12,
        push: 26,
      });
      K.icon('flecha', 'aural', 1.7, 2.25, { w: 'A', q: Math.PI, r: 13, dy: -74 });
    },
  ),
  'vacuum-wave': ofPieces(
    1.3,
    3766,
    [
      [0.1, 'typeFighting'],
      [0.42, 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.3);
      K.lean(0.05, 0.3, 0.4);
      const u = span(t, 0.18, 0.42);
      if (u > 0 && t < 0.5)
        for (const o of [0, 0.1, 0.2]) {
          const v = Math.max(0, u - o),
            P: Point[] = [];
          for (let i = 0; i <= 10; i++) {
            const q = (i / 10 - 0.5) * 2.4;
            P.push([
              mix(A.mx, D.x, v) + z * Math.cos(q) * 26 - z * 20,
              mix(A.my, D.y, v) + Math.sin(q) * 34,
            ]);
          }
          K.ln(P, 6 - o * 18, o ? 'viento' : 'aural');
        }
      K.hit(0.42, 'aural', { n: 4, star: 30, ring: 60, sp: 16 });
      K.rings('viento', { w: 'D', t0: 0.46, n: 2, R0: 70, R1: 10, len: 0.35 });
    },
  ),
  'vital-throw': ofPieces(
    1.9,
    3903,
    [
      [0.1, 'typeFighting'],
      [0.98, 'impact'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.4);
      K.rings('oro', { t0: 0.1, n: 2, R1: 80 });
      const c = soft(span(t, 0.25, 0.55)),
        q = span(t, 0.6, 0.98);
      s.d.x = -z * 110 * c * (1 - q);
      s.d.y = (30 * c - 110 * Math.sin(Math.PI * q)) * (1 - q * 0.99);
      s.d.rot = z * TAU * 1.5 * q * (t < 1 ? 1 : 0);
      s.a.x += z * 60 * K.env(0.2, 1.1, 0.2, 0.3);
      K.lean(0.5, 0.95, 0.5);
      K.winds('oro', { n: 4, t0: 0.55, t1: 1, w: 2.4, amp: 20 });
      K.hit(0.98, 'oro', { star: 60, R: 100, n: 22, ring: 90, flash: 0.4, shake: 8, push: 6 });
    },
  ),
  'focus-punch:1': ofPieces(1.3, 4102, [[0.05, 'charge']], () => {
    K.dk(0.55);
    K.gather('lucha', 0.05, 1.1, { R: 130, n: 34, r: 4 });
    K.rings('lucha', { t0: 0.12, n: 4, gap: 0.2, R0: 110, R1: 20 });
    K.aura('lucha', { t0: 0.3, t1: 1.25, size: 14, n: 32 });
  }),
  'focus-punch:2': ofPieces(
    1.7,
    4239,
    [
      [0.2, 'typeFighting'],
      [0.48, 'heavyBlow'],
      [0.5, 'explosion'],
    ],
    () => {
      K.dk(0.8);
      K.aura('lucha', { t0: 0, t1: 0.4, size: 16, n: 36 });
      K.run(0.2, 0.4, 1, 1.4, { gap: 74, e: inn, back: 0 });
      K.strike('puno', 'rojo', 0.3, 0.48, { r: 46, dist: 130, hold: 0.3 });
      K.hit(0.48, 'rojo', {
        len: 0.6,
        R: 170,
        n: 50,
        size: 19,
        star: 100,
        ring: 170,
        flash: 0.8,
        shake: 13,
        push: 26,
        open: 2.4,
      });
      K.cracks('roca', 0.48, 1.4, { L: 150, n: 8 });
    },
  ),
  'focus-punch:fail': ofPieces(
    1.1,
    4500,
    [
      [0.25, 'locked'],
      [0.45, 'statFall'],
    ],
    () => {
      K.dk(0.25);
      K.aura('lucha', { t0: 0, t1: 0.4, size: 12, n: 22 });
      K.sway(0.25, 0.7, 3, 46);
      K.icon('aviso', 'oro', 0.22, 0.75, { w: 'A', r: 14, dy: -82, mode: 'shake' });
      K.clouds('oscuro', { w: 'A', t0: 0.4, t1: 1.05, n: 6, W: 90, H: 60, r: 9 });
    },
  ),
};

export default MOVES;
