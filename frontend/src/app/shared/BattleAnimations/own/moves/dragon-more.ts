import type { OwnMove } from '../frame';
import { inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { X } from '../shortcuts';
import { resting } from './turns-more';

type Point = [x: number, y: number];

export default {
  'breaking-swipe': ofPieces(
    1.7,
    1804,
    [
      [0.1, 'typeDragon'],
      [0.62, 'heavyBlow'],
      [0.98, 'statFall'],
    ],
    (t, s, _A, D, z) => {
      K.dk(0.45);
      X.R(0.5, { stay: 0.5 });
      s.a.rot = -z * 0.6 * K.env(0.1, 0.5) + z * TAU * soft(span(t, 0.48, 0.85));
      K.ln(
        X.arc(
          D.x - z * 20,
          D.y + 20,
          110,
          z > 0 ? 2.8 : 0.34,
          z > 0 ? 2.8 - 3.6 * out(span(t, 0.48, 0.74)) : 0.34 + 3.6 * out(span(t, 0.48, 0.74)),
          0.5,
        ),
        19 * K.env(0.48, 0.98, 0.04, 0.22),
        'dragon',
      );
      K.hit(0.62, 'dragon', { star: 60, n: 14, R: 105, ring: 80, shake: 8 });
      X.down(1, 'rojo', 0.98, 1.62);
    },
  ),
  'clanging-scales': ofPieces(
    2,
    1150,
    [
      [0.1, 'typeDragon'],
      [0.82, 'impact'],
      [1.3, 'statFall'],
    ],
    (t, s, A) => {
      K.dk(0.6);
      s.a.x += Math.sin(t * 50) * 4 * K.env(0.05, 1.2);
      for (let i = 0; i < 8; i++) {
        const q = (i / 8) * TAU;
        K.gl(
          'escudo',
          A.x + Math.cos(q) * 56,
          A.y + Math.sin(q) * 52,
          17 * K.env(0.05, 1.2),
          q + 1.57 + Math.sin(t * 40) * 0.2,
          'oro',
        );
      }
      K.waves('oro', { t0: 0.3, n: 7, gap: 0.09, r1: 74 });
      K.waves('dragon', { t0: 0.34, n: 6, gap: 0.09, r1: 58 });
      K.quake(0.3, 1.2, 5);
      K.hit(0.82, 'dragon', { R: 120, n: 18, star: 60, ring: 110, shake: 8 });
      X.down(1, 'metal', 1.3, 1.92, 'A');
    },
  ),
  'clangorous-soul': ofPieces(
    2,
    1698,
    [
      [0.1, 'typeDragon'],
      [1, 'statRiseHigh'],
    ],
    (t, s) => {
      K.dk(0.6);
      s.a.x += Math.sin(t * 50) * 4 * K.env(0.05, 1.1);
      K.rings('oro', { t0: 0.1, n: 6, gap: 0.13, R1: 130 });
      K.blinkA(0.5, 0.8);
      K.aura('dragon', { t0: 0.5, t1: 1.9, size: 16, n: 38 });
      K.orbit('escudo', 'oro', { n: 7, R: 64, r: 13, t0: 0.1, t1: 1.7 });
      X.up(5, 'oro', 1, 1.92);
    },
  ),
  'core-enforcer': ofPieces(
    2.2,
    951,
    [
      [0.1, 'typeDragon'],
      [1, 'explosion'],
    ],
    (t, _s, A, D) => {
      K.dk(0.75);
      const P: Point[] = [
          [D.x - 74, D.foot],
          [D.x + 74, D.foot],
          [D.x - 74, D.y - 60],
          [D.x + 74, D.y - 60],
        ],
        u = span(t, 0.3, 0.9) * 3,
        n = Math.min(3, Math.floor(u)),
        w = 1 - span(t, 1.5, 1.8);
      if (u > 0) {
        const L = P.slice(0, n + 1);
        if (n < 3) L.push([mix(P[n][0], P[n + 1][0], u - n), mix(P[n][1], P[n + 1][1], u - n)]);
        K.ln(L, 11 * w, 'cura');
        K.ln([[A.mx, A.my], L[L.length - 1]], 9 * K.env(0.3, 0.95, 0.05, 0.08), 'cura');
      }
      X.big(1, 'cura', { a: -1.57, open: 2.6, R: 165, n: 30 });
    },
  ),
  'draco-meteor': ofPieces(
    2.4,
    509,
    [
      [0.1, 'typeDragon'],
      [0.96, 'volley'],
      [1.1, 'volley'],
      [1.38, 'volley'],
      [1.52, 'volley'],
      [1.66, 'volley'],
      [1.8, 'statFallLow'],
    ],
    (t, s, A, D, z) => {
      K.dk(0.8);
      K.ln(
        [
          [A.mx, A.my],
          [mix(A.x, s.w / 2, 0.5), -20],
        ],
        13 * K.env(0.15, 0.6, 0.1, 0.2),
        'dragon',
      );
      for (let i = 0; i < 7; i++) {
        const T = 0.62 + i * 0.14,
          u = inn(span(t, T, T + 0.34)),
          X = D.x + (rnd(i + 2) - 0.5) * 150,
          Y = D.foot - 10 - rnd(i) * 30;
        if (u > 0 && u < 1)
          for (let k = 0; k < 11; k++)
            K.F(
              X - z * (130 * (1 - u) + k * 6),
              mix(-30, Y, u) - k * 10,
              23 - k * 1.7,
              k / 11,
              k < 2 ? 'w' : 'dragon',
            );
        K.hit(T + 0.34, i % 2 ? 'dragon' : 'aural', {
          w: [X, Y],
          a: -1.57,
          open: 2.4,
          star: 38,
          n: 9,
          ring: 60,
          push: 5,
          shake: 7,
        });
      }
      K.flash(1.3, 0.5);
      X.down(2, 'rosa', 1.8, 2.35, 'A');
    },
  ),
  'dragon-cheer': ofPieces(1.8, 2701, [[0.1, 'typeDragon']], (_t, _s, A) => {
    K.dk(0.35);
    K.hop(0.05, 0.3, 12);
    K.hop(0.38, 0.62, 12);
    K.waves('dragon', { w: 'A', to: [A.x, A.y - 110], t0: 0.1, n: 5, gap: 0.13, r1: 60, sq: 0.4 });
    K.icon('diana', 'rojo', 0.6, 1.7, { w: 'A', r: 20, dy: -84 });
    K.aura('dragon', { t0: 0.5, t1: 1.7 });
  }),
  'dragon-darts': ofPieces(
    1.7,
    1468,
    [
      [0.1, 'typeDragon'],
      [0.58, 'impact'],
      [0.91, 'impact'],
    ],
    (t, _s, A, D, z) => {
      K.dk(0.4);
      [
        [0.22, -1],
        [0.55, 1],
      ].forEach(([T, k]) => {
        const u = span(t, T, T + 0.36),
          x = mix(A.x, D.x, u),
          q = mix(A.y - 40, D.y, u) + k * Math.sin(u * Math.PI) * 54;
        if (u > 0 && u < 1) {
          K.gl('flecha', x, q, 21, K.ang() + 1.57 - k * Math.cos(u * Math.PI) * 0.7 * z, 'dragon');
          for (let i = 1; i < 9; i++)
            K.F(x - z * i * 7, q - k * i * 2 * Math.cos(u * Math.PI), 10 - i, i / 9, 'aural');
        }
        K.hit(T + 0.36, 'dragon', {
          w: [D.x + k * 16, D.y + k * 12],
          star: 46,
          n: 10,
          ring: 60,
          shake: 6,
        });
      });
    },
  ),
  'dragon-energy': ofPieces(
    2.2,
    2184,
    [
      [0, 'charge'],
      [0.62, 'typeDragon'],
      [0.82, 'explosion'],
      [1.3, 'impact'],
    ],
    () => {
      K.dk(0.75);
      K.aura('dragon', { t0: 0.05, t1: 1.6, size: 19, n: 50, h: 1.7 });
      for (let i = 0; i < 3; i++)
        K.beam((['dragon', 'aural', 'rojo'] as const)[i], 0.62 + i * 0.05, 1.6, {
          w: 15 - i * 3,
          amp: 16,
          wave: 5 + i,
          over: 90,
        });
      K.quake(0.62, 1.6, 6);
      X.big(0.82, 'dragon', { R: 170 });
      K.hit(1.3, 'aural', { R: 110, n: 20, star: 0, ring: 120 });
    },
  ),
  'dragon-hammer': ofPieces(
    1.8,
    1225,
    [
      [0.1, 'typeDragon'],
      [0.7, 'quake'],
    ],
    (t, _s, _A, D, z) => {
      K.dk(0.45);
      X.R(0.66, { arc: 60, in: 0.4 });
      const u = inn(span(t, 0.5, 0.7));
      if (t > 0.25 && t < 1) {
        K.ln(
          [
            [D.x - z * 66, D.y - 20],
            [D.x - z * 8, D.y - 96 + 86 * u],
          ],
          13 * K.env(0.25, 1, 0.1, 0.12),
          'dragon',
        );
        K.gl(
          'piedra',
          D.x - z * 6,
          D.y - 104 + 94 * u,
          32 * K.env(0.25, 1, 0.1, 0.12),
          u,
          'dragon',
        );
      }
      K.hit(0.7, 'dragon', { star: 70, R: 110, n: 18, ring: 90, shake: 11 });
      K.cracks('lodo', 0.7, 1.6);
    },
  ),
  'dragon-rage': ofPieces(
    1.8,
    341,
    [
      [0.05, 'typeDragon'],
      [0.8, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.5);
      K.aura('dragon', { t0: 0.05, t1: 0.5 });
      for (let i = 0; i < 26; i++) {
        const u = (t - 0.3 - i * 0.014) / 0.5;
        if (u > 0 && u < 1)
          K.F(
            mix(A.mx, D.x, u),
            mix(A.my, D.y, u) + Math.sin(u * 9) * 24,
            20 - i * 0.5,
            i / 30,
            'dragon',
          );
      }
      K.hit(0.8, 'dragon', { R: 115, n: 24, star: 46, ring: 90, shake: 7 });
    },
  ),
  'dynamax-cannon': ofPieces(
    2.3,
    1393,
    [
      [0, 'charge'],
      [0.75, 'typeDragon'],
      [0.92, 'explosion'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.8);
      K.gather('rojo', 0.05, 0.75, { w: 'M', R: 140, n: 36 });
      K.size('A', 1.18, 0.1, 1.7);
      K.beam('rojo', 0.75, 1.7, { w: 30, over: 130, amp: 3 });
      K.beam('rosa', 0.79, 1.65, { w: 15, over: 130, amp: 5 });
      K.quake(0.75, 1.7, 8);
      X.big(0.92, 'rojo', { R: 180, star: 60, ring: 170, flash: 0.8 });
      for (let i = 0; i < 4; i++)
        K.ln(
          X.arc(D.x, D.y, 80 + i * 26, t * 4 + i, t * 4 + i + 4, 0.34),
          5 * K.env(0.95, 1.9),
          'rojo',
          0.8,
          i % 2,
        );
    },
  ),
  eternabeam: ofPieces(
    2.4,
    1817,
    [
      [0, 'charge'],
      [0.82, 'typeDragon'],
      [1, 'explosion'],
    ],
    (t, _s, A) => {
      K.dk(0.9);
      K.wash('rojo', 0.18, 0.1, 2.3);
      K.gather('rojo', 0.05, 0.8, { R: 170, n: 44, r: 4 });
      for (let i = 0; i < 3; i++)
        K.ln(
          X.arc(
            A.x,
            A.y - 10,
            76 + i * 12,
            t * 5 * (i % 2 ? -1 : 1),
            t * 5 * (i % 2 ? -1 : 1) + 4.6,
            0.5,
          ),
          5 * K.env(0.1, 1.8),
          i % 2 ? 'sombra' : 'rojo',
        );
      for (const [w, p1, k] of [
        [36, 'sombra', 7],
        [24, 'rojo', 4],
        [10, 'rosa', 9],
      ] as const)
        K.beam(p1, 0.82, 1.85, { w, over: 140, amp: k });
      K.quake(0.82, 1.9, 9);
      X.big(1, 'rojo', { R: 185, star: 70, ring: 185, flash: 0.9 });
    },
  ),
  'fickle-beam': ofPieces(
    1.9,
    2533,
    [
      [0.1, 'typeDragon'],
      [0.72, 'impact'],
    ],
    (_t, _s, A, D, z) => {
      K.dk(0.6);
      for (const k of [-1, 0, 1]) {
        const T = 0.3 + (k + 1) * 0.1,
          f = K.env(T, T + 0.75, 0.08, 0.2),
          y0 = A.y - 50 + k * 14 - Math.abs(k) * -10;
        K.gl('ojo', A.x + k * 26, y0, 9 * K.env(0.05, 1.2), 0, 'cura');
        if (f > 0)
          K.ln(
            [
              [A.x + k * 26, y0],
              [D.x + z * 50, D.y + k * 26],
            ],
            8 * f,
            (['rosa', 'cura', 'aural'] as const)[k + 1],
          );
      }
      K.hit(0.72, 'dragon', { R: 115, n: 20, star: 50, ring: 90 });
      K.icon('duda', 'oro', 1.1, 1.8, { w: 'A', r: 14, dy: -86 });
    },
  ),
  'glaive-rush': ofPieces(
    2,
    2396,
    [
      [0.1, 'typeDragon'],
      [0.82, 'heavyBlow'],
    ],
    (t, _s, _A, _D, z) => {
      K.dk(0.6);
      X.R(0.8, { in: 0.3, gap: 10, back: 20, arc: 0 });
      const [x, q] = K.pos('A');
      K.gl(
        'cuerno',
        x + z * 60,
        q - 6,
        44 * K.env(0.15, 1.05, 0.15, 0.12),
        z > 0 ? 0 : Math.PI,
        'metal',
      );
      if (t > 0.48 && t < 0.84)
        for (let i = 0; i < 18; i++)
          K.F(
            x - z * i * 9,
            q + (rnd(i) - 0.5) * 46,
            16 - i * 0.7,
            i / 18,
            i % 2 ? 'dragon' : 'aural',
          );
      X.big(0.82, 'dragon', { R: 155, a: z > 0 ? 0 : Math.PI, open: 1.6, star: 84, shake: 11 });
      K.icon('aviso', 'rojo', 1.35, 1.92, { w: 'A', r: 14, dy: -82, mode: 'shake' });
    },
  ),
  'nihil-light': ofPieces(
    2.3,
    2807,
    [
      [0.1, 'typeDragon'],
      [1.02, 'explosion'],
    ],
    (t, _s, A) => {
      K.dk(0.95);
      const u = out(span(t, 0.1, 0.8));
      K.gl('bola', A.x, A.y - 90, 30 * u * (1 - span(t, 0.85, 0.95)), 0, 'luz');
      for (let i = 0; i < 16; i++) {
        const q = (i / 16) * TAU + 0.1,
          f = K.env(0.8, 1.6, 0.06, 0.5);
        K.ln(
          [
            [A.x, A.y - 90],
            [A.x + Math.cos(q) * 460, A.y - 90 + Math.sin(q) * 360],
          ],
          11 * f,
          i % 2 ? 'luz' : 'cura',
          0.8,
          i % 2,
        );
      }
      X.big(1.02, 'luz', { R: 180, star: 104, ring: 180, flash: 1, shake: 11 });
      K.tint('D', 'luz', 1, 1.02, 1.9, 4);
    },
  ),
  'order-up': ofPieces(
    1.8,
    2166,
    [
      [0.1, 'typeDragon'],
      [0.72, 'punch'],
    ],
    (_t, _s, A) => {
      K.dk(0.3);
      K.icon('tambor', 'metal', 0.05, 0.5, { w: 'A', r: 17, dy: -78 });
      X.R(0.7, { arc: 36 });
      K.strike('bola', 'oro', 0.5, 0.72, { r: 28, q: -1.57, dist: 100 });
      K.hit(0.72, 'dragon', { star: 60, n: 14, ring: 80, shake: 7 });
      for (let i = 0; i < 3; i++)
        K.gl(
          'brillo',
          A.x + (i - 1) * 26,
          A.y - 84,
          12 * K.env(1.1 + i * 0.08, 1.72),
          0,
          (['rojo', 'oro', 'aural'] as const)[i],
        );
    },
  ),
  'roar-of-time': ofPieces(
    2.4,
    646,
    [
      [0.1, 'typeDragon'],
      [1.05, 'explosion'],
    ],
    (t, s) => {
      K.dk(0.85);
      K.gl('reloj', s.w / 2, (90 * s.h) / 238, 80 * K.env(0.1, 2.1, 0.4, 0.3), 0, 'dragon', 0.5, 1);
      for (const [L, sp1, w] of [
        [60, 9, 6],
        [42, 1.6, 8],
      ])
        K.ln(
          [
            [s.w / 2, (90 * s.h) / 238],
            [s.w / 2 + Math.cos(-t * sp1) * L, (90 * s.h) / 238 + Math.sin(-t * sp1) * L],
          ],
          w * K.env(0.2, 2),
          'aural',
          0.8,
          1,
        );
      K.waves('dragon', { t0: 0.5, n: 7, gap: 0.1, r1: 80, len: 0.55 });
      K.waves('aural', { t0: 0.55, n: 6, gap: 0.1, r1: 60 });
      s.wobble = 4 * K.env(0.5, 1.8);
      K.quake(0.6, 1.6, 7);
      X.big(1.05, 'dragon', { R: 175, star: 90, ring: 170, flash: 0.7 });
    },
  ),
  'scale-shot': ofPieces(
    1.7,
    1954,
    [
      [0.1, 'typeDragon'],
      [0.48, 'volley'],
      [0.63, 'volley'],
      [0.78, 'volley'],
      [0.93, 'volley'],
      [1.08, 'impact'],
      [1.15, 'statFall'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.35);
      for (let i = 0; i < 5; i++) {
        const T = 0.2 + i * 0.15;
        K.shots('escudo', i % 2 ? 'aural' : 'dragon', {
          n: 1,
          t0: T,
          fl: 0.28,
          r: 15,
          spr: 0,
          spin: 12,
          arc: (i - 2) * 14,
          to: [D.x, D.y + (i - 2) * 16],
          pop: 0,
        });
        K.hit(T + 0.28, 'dragon', {
          w: [D.x, D.y + (i - 2) * 16],
          star: 30,
          n: 4,
          ring: 40,
          push: 6,
        });
      }
      K.icon('flecha', 'aural', 1.15, 1.65, { w: 'A', r: 12, dx: -12, dy: -82 });
      K.icon('flecha', 'metal', 1.15, 1.65, { w: 'A', r: 12, dx: 14, dy: -82, q: Math.PI });
    },
  ),
  'spacial-rend': ofPieces(
    2.1,
    783,
    [
      [0.1, 'typeDragon'],
      [0.5, 'cut'],
      [0.85, 'explosion'],
    ],
    (t, _s, _A, D) => {
      K.dk(0.8);
      const f = K.env(0.55, 1.5, 0.05, 0.3),
        g1 = 34 * Math.sin(Math.PI * span(t, 0.6, 1.45));
      if (f > 0)
        for (const [w, p1] of [
          [g1 + 20, 'rosa'],
          [g1 + 8, 'oscuro'],
          [g1, 'sombra'],
        ] as const)
          K.ln(
            [
              [D.x + 74, D.y - 96],
              [D.x + 14, D.y - 20],
              [D.x - 10, D.y + 14],
              [D.x - 70, D.y + 88],
            ],
            w * f,
            p1,
          );
      K.cuts('rosa', { t0: 0.5, q: 0.9, L: 130, w: 30, c: 6, len: 0.4 });
      K.hit(0.85, 'rosa', { R: 140, n: 20, star: 76, ring: 140, sp: 26, flash: 0.5, shake: 9 });
      for (let i = 0; i < 8; i++)
        K.gl(
          'gema',
          D.x + Math.cos(i) * 80 * span(t, 0.85, 1.6),
          D.y + Math.sin(i * 2) * 60 * span(t, 0.85, 1.6),
          10 * K.env(0.85, 1.6),
          t * 5 + i,
          i % 2 ? 'rosa' : 'psi',
        );
    },
  ),
  'roar-of-time:2': resting('dragon', [[0.1, 'moveFailed']]),
  'eternabeam:2': resting('rojo', [[0.1, 'moveFailed']]),
} satisfies Record<string, OwnMove>;
