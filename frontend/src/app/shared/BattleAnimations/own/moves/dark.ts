import { OwnMove } from '../frame';
import { inn, mix, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';

export default {
  assurance: ofPieces(
    1.6,
    279,
    [
      [0.1, 'typeDark'],
      [0.42, 'punch'],
      [0.62, 'punch'],
    ],
    () => {
      K.dk(0.55);
      K.run(0.12, 0.38, 1, 1.35);
      K.strike('puno', 'oscuro', 0.28, 0.42, { r: 18, dist: 60, dy: 18, tail: 0 });
      K.hit(0.42, 'oscuro', { n: 0, star: 28, ring: 30, push: 5 });
      K.strike('puno', 'rojo', 0.48, 0.62, { r: 30, q: -1.2, dist: 100, face: 1.2 });
      K.hit(0.62, 'rojo', { R: 100, n: 20, star: 58, ring: 80, shake: 7 });
    },
  ),
  bite: ofPieces(
    1.4,
    261,
    [
      [0.1, 'typeDark'],
      [0.46, 'bite'],
    ],
    () => {
      K.dk(0.4);
      K.run(0.08, 0.32, 0.95, 1.25, { gap: 82 });
      K.jaws('luz', 0.16, 0.46, { r: 34 });
      K.hit(0.46, 'oscuro', { R: 60, n: 8, star: 36, ring: 44 });
    },
  ),
  crunch: ofPieces(
    1.8,
    460,
    [
      [0.1, 'typeDark'],
      [0.56, 'bite'],
      [0.84, 'bite'],
    ],
    () => {
      K.dk(0.7);
      K.run(0.08, 0.34, 1.2, 1.55, { gap: 86 });
      K.jaws('sombra', 0.14, 0.56, { r: 56, again: 1 });
      K.hit(0.56, 'sombra', { R: 90, n: 20, star: 50, ring: 70, shake: 8 });
      K.hit(0.84, 'rojo', { R: 70, n: 12, star: 40, ring: 60, shake: 7 });
      K.cracks('sombra', 0.58, 1.4);
      K.icon('flecha', 'sombra', 1.2, 1.75, { q: Math.PI, r: 12, dy: -56 });
    },
  ),
  'dark-pulse': ofPieces(
    1.9,
    721,
    [
      [0.05, 'typeDark'],
      [0.9, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.8);
      K.gather('sombra', 0.05, 0.4, { R: 90 });
      for (let i = 0; i < 6; i++) {
        const a = (t - 0.38 - i * 0.11) / 0.5;
        if (a > 0 && a < 1)
          for (let k = 0; k < 16; k++) {
            const q = (k / 16) * TAU + a * 3,
              R = mix(8, 48, a);
            K.F(
              mix(A.mx, D.x, a) + Math.cos(q) * R * 0.5,
              mix(A.my, D.y, a) + Math.sin(q) * R,
              8,
              0.2 + a * 0.5,
              i % 2 ? 'sombra' : 'oscuro',
            );
          }
      }
      K.hit(0.9, 'sombra', { R: 110, n: 26, star: 0, ring: 100, shake: 7 });
      K.blink(0.9, 1.6, 8);
    },
  ),
  'fake-tears': ofPieces(1.8, 858, [[0.1, 'typeDark']], (t, _s, A, _D, z) => {
    K.dk(0.15);
    K.sway(0.1, 0.9, 3, 30);
    for (const v of [-1, 1])
      for (let i = 0; i < 8; i++) {
        const u = (t - 0.12 - i * 0.1) / 0.5;
        if (u > 0 && u < 1)
          K.gl(
            'gota',
            A.x + v * (16 + 46 * u),
            A.y - 44 - 40 * Math.sin(u * Math.PI) + 40 * u,
            7,
            v * u,
            'agua',
          );
      }
    K.icon('mascara', 'oscuro', 1, 1.5, { w: 'A', r: 14, dx: 40 * z, dy: -60 });
    K.icon('corazon', 'aural', 0.95, 1.7, { r: 16, dy: -54, mode: 'shake' });
    K.lean(0.95, 1.6, -0.14, 'D');
  }),
  flatter: ofPieces(
    1.8,
    902,
    [
      [0.1, 'typeDark'],
      [0.55, 'volley'],
      [0.69, 'volley'],
      [0.83, 'volley'],
      [0.97, 'volley'],
    ],
    () => {
      K.dk(0.2);
      K.shots('nota', 'rosa', {
        n: 4,
        t0: 0.1,
        gap: 0.14,
        fl: 0.45,
        r: 11,
        arc: 40,
        spr: 60,
        face: 0,
        pop: 0.4,
      });
      K.orbit('estrella', 'oro', {
        w: 'D',
        n: 6,
        R: 56,
        r: 9,
        spin: 3,
        t0: 0.7,
        t1: 1.6,
        dy: -10,
        rise: 1,
      });
      K.icon('flecha', 'rosa', 0.85, 1.3, { r: 13, dy: -62 });
      K.orbit('espiral', 'sombra', { w: 'D', n: 2, R: 34, dy: -48, r: 9, t0: 1.25, t1: 1.78 });
    },
  ),
  fling: ofPieces(
    1.5,
    977,
    [
      [0.1, 'typeDark'],
      [0.64, 'impact'],
    ],
    () => {
      K.dk(0.2);
      K.spin(0.08, 0.36, 1);
      K.shots('carta', 'lodo', {
        n: 1,
        t0: 0.32,
        fl: 0.32,
        r: 18,
        arc: 46,
        spr: 0,
        spin: 16,
        tail: 4,
        pop: 0,
      });
      K.hit(0.64, 'luz', { R: 80, n: 8, star: 48, ring: 50 });
      K.shots('estrella', 'oro', {
        w: 'D',
        n: 4,
        t0: 0.65,
        gap: 0.02,
        fl: 0.5,
        spr: 120,
        arc: 60,
        r: 8,
        spin: 9,
        pop: 0,
      });
    },
  ),
  'knock-off': ofPieces(
    1.6,
    1238,
    [
      [0.1, 'typeDark'],
      [0.52, 'cut'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.5);
      K.run(0.1, 0.36, 1, 1.35);
      K.strike('palma', 'sombra', 0.34, 0.52, {
        r: 28,
        q: z > 0 ? -2.6 : -0.54,
        dist: 100,
        face: z * 0.6,
      });
      K.cuts('sombra', { t0: 0.46, q: 0.6, L: 80, w: 16 });
      K.hit(0.52, 'sombra', { R: 80, star: 50, n: 12 });
      const u = span(t, 0.54, 1.2);
      if (u > 0 && u < 1)
        K.gl(
          'bayas',
          D.x + z * 110 * u,
          D.y - 90 * Math.sin(u * Math.PI) + 60 * u,
          13,
          u * 12,
          'rojo',
        );
    },
  ),
  memento: ofPieces(2.1, 1313, [[0.1, 'typeDark']], (t, s, A, D) => {
    K.dk(0.85);
    s.a.op = 1 - 0.85 * K.env(0.35, 1.7, 0.5, 0.35);
    for (let i = 0; i < 24; i++) {
      const u = (t - 0.25 - rnd(i) * 0.5) / 0.8;
      if (u > 0 && u < 1)
        K.F(
          mix(A.x + (rnd(i) - 0.5) * 70, D.x + (rnd(i + 5) - 0.5) * 60, soft(u)),
          mix(A.y, D.y, soft(u)) - Math.sin(u * Math.PI) * 60 * (rnd(i + 9) - 0.2),
          13 * Math.sin(Math.PI * u),
          u * 0.8,
          'sombra',
        );
    }
    K.icon('calavera', 'sombra', 0.8, 1.5, { r: 20, dy: -58 });
    K.clouds('oscuro', { t0: 0.9, t1: 2.05, n: 10, r: 15 });
    K.icon('flecha', 'aural', 1.3, 2, { q: Math.PI, r: 14, dx: -18, dy: -10 });
    K.icon('flecha', 'aural', 1.4, 2.05, { q: Math.PI, r: 14, dx: 18, dy: -10 });
  }),
  'nasty-plot': ofPieces(1.8, 1543, [[0.1, 'typeDark']], () => {
    K.dk(0.65);
    K.icon('nube', 'oscuro', 0.1, 1.1, { w: 'A', r: 24, dx: 6, dy: -86 });
    K.icon('calavera', 'rojo', 0.35, 1.05, { w: 'A', r: 10, dx: 6, dy: -84 });
    K.icon('brillo', 'oro', 1.05, 1.5, { w: 'A', r: 22, dy: -84, spin: 4 });
    K.flash(1.05, 0.2);
    K.aura('sombra', { t0: 0.6, t1: 1.75, n: 28 });
    K.lean(0.9, 1.4, 0.15);
  }),
  'night-slash': ofPieces(
    1.6,
    1711,
    [
      [0.1, 'typeDark'],
      [0.44, 'cut'],
    ],
    (_t, s) => {
      K.dk(0.85, 1.35);
      s.a.op = 1 - 0.9 * K.env(0.1, 0.42, 0.12, 0.08);
      K.run(0.12, 0.38, 1, 1.35, { arc: 0 });
      K.cuts('sombra', { t0: 0.44, q: 0.75, L: 90, w: 24, c: 16, len: 0.44 });
      K.cuts('rojo', { t0: 0.5, q: 0.75, L: 74, w: 9, c: 16 });
      K.hit(0.52, 'sombra', { R: 90, star: 0, n: 16, ring: 80, flash: 0.3, shake: 6 });
    },
  ),
  payback: ofPieces(
    1.8,
    1724,
    [
      [0.1, 'typeDark'],
      [0.84, 'cut'],
    ],
    () => {
      K.dk(0.65);
      K.hit(0.12, 'luz', { w: 'A', n: 0, star: 26, ring: 30, shake: 2 });
      K.lean(0.12, 0.45, -0.3);
      K.aura('oscuro', { t0: 0.25, t1: 0.85, n: 30 });
      K.icon('ojo', 'rojo', 0.35, 0.8, { w: 'A', r: 14, dy: -76 });
      K.run(0.7, 0.86, 1.25, 1.6, { e: inn });
      K.cuts('oscuro', { t0: 0.84, q: 2.4, L: 86, w: 24, c: -14 });
      K.strike('puno', 'sombra', 0.78, 0.92, { r: 26, dist: 70 });
      K.hit(0.92, 'sombra', { R: 110, n: 24, star: 60, ring: 90, shake: 8 });
    },
  ),
  'sucker-punch': ofPieces(
    1.3,
    2016,
    [
      [0.1, 'typeDark'],
      [0.36, 'punch'],
    ],
    (t, s, _A, _D, z) => {
      K.dk(0.7, 1.1);
      s.a.op = 1 - 0.8 * K.env(0.06, 0.3, 0.08, 0.05);
      K.run(0.08, 0.28, 0.85, 1.12, { gap: 46, arc: -20, e: inn });
      K.strike('puno', 'oscuro', 0.24, 0.36, {
        r: 25,
        q: z > 0 ? 2.5 : 0.64,
        dist: 70,
        face: -z * 0.6,
      });
      K.hit(0.36, 'oscuro', { R: 80, star: 52, n: 12, ring: 60, a: -1, shake: 6 });
      s.d.y -= 18 * Math.sin(Math.PI * span(t, 0.36, 0.7));
    },
  ),
  switcheroo: ofPieces(1.8, 2091, [[0.1, 'typeDark']], (t, _s, A, D) => {
    K.dk(0.5);
    K.ghosts(0.1, 0.5, 3, 14, 'oscuro');
    for (const [a, b, k, c, v] of [
      [A, D, 'bayas', 'rojo', -1],
      [D, A, 'gema', 'aural', 1],
    ] as const) {
      const u = soft(span(t, 0.3, 1.1));
      if (t > 0.15 && u < 1)
        K.gl(
          k,
          mix(a.x, b.x, u),
          mix(a.y, b.y, u) + v * Math.sin(u * Math.PI) * 54,
          14,
          u * TAU * 2,
          c,
        );
    }
    K.orbit('duda', 'sombra', { w: 'D', n: 2, R: 30, dy: -56, r: 10, t0: 1.05, t1: 1.75 });
    K.sparks(1.1, A.x, A.y, { n: 12, R: 50, c: 'aural' });
  }),
  taunt: ofPieces(1.7, 2073, [[0.1, 'typeDark']], (t, _s, _A, _D, z) => {
    K.dk(0.3);
    K.sway(0.1, 0.7, 7, 16);
    K.icon('mano', 'luz', 0.15, 0.85, {
      w: 'A',
      r: 17,
      dx: z * 50,
      dy: -40 + Math.sin(t * 16) * 5,
      fl: -z,
    });
    K.waves('sombra', { t0: 0.3, n: 3, gap: 0.14 });
    K.icon('cruz', 'rojo', 0.8, 1.6, { r: 16, dy: -56, mode: 'shake' });
    K.tint('D', 'rojo', 0.45, 0.8, 1.6);
    K.size('D', 1.08, 0.8, 1.5);
  }),
} as Record<string, OwnMove>;
