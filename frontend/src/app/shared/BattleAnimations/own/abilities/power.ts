import type { OwnMove } from '../frame';
import { TAU, inn, mix, out, rnd, soft, span } from '../maths';
import { K, ofAbility } from '../pieces';
import { rises } from './signs';

/** Those that make a move stronger */
export default {
  blaze: ofAbility(1.5, 4539, [[0.02, 'typeFire']], () => {
    K.dk(0.45);
    K.rings('lucha', { w: [K.pos('A')[0], K.pos('A')[1] + 52], t0: 0.02, n: 3, sq: 0.28, R1: 110 });
    K.aura('n', { t0: 0.1, t1: 1.45, size: 18, n: 44, h: 1.6 });
  }),
  torrent: ofAbility(1.5, 4738, [[0.02, 'typeWater']], (t, _s, A) => {
    K.dk(0.4);
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < 24; i++) {
        const u = i / 24,
          q = u * 6 - t * 9 + k * Math.PI,
          Z = Math.sin(q);
        K.F(
          A.x + Math.cos(q) * (64 - u * 14),
          A.foot - 6 - u * 140 * K.env(0.05, 1.4, 0.3, 0.25),
          9 * K.env(0.05, 1.4),
          0.1 + u * 0.4,
          'agua',
          Z < 0 ? 1 : 0,
        );
      }
    K.lz('A', 'agua', 130, K.env(0.05, 1.4));
  }),
  overgrow: ofAbility(1.5, 4906, [[0.02, 'typeGrass']], (t, _s, A) => {
    K.dk(0.35);
    for (let i = 0; i < 9; i++) {
      const u = out(span(t, 0.04 + i * 0.03, 0.4 + i * 0.03)) * (1 - span(t, 1.25, 1.45)),
        q = (i - 4) * 0.22,
        x = A.x + (i - 4) * 16;
      K.ln(
        [
          [x, A.foot],
          [x + Math.sin(q) * 60 * u, A.foot - 90 * u],
        ],
        4 * u,
        'planta',
        1,
        i % 2,
      );
      K.gl('hoja', x + Math.sin(q) * 60 * u, A.foot - 96 * u, 13 * u, q, 'planta', 1, i % 2);
    }
    K.orbit('hoja', 'planta', { n: 6, R: 70, r: 8, spin: 5, t0: 0.3, t1: 1.4 });
  }),
  swarm: ofAbility(1.5, 4950, [[0.02, 'typeBug']], (t, _s, A) => {
    K.dk(0.35);
    for (let i = 0; i < 26; i++) {
      const q = rnd(i) * TAU + t * (6 + 3 * rnd(i + 3)),
        R = 34 + 50 * rnd(i + 7),
        Z = Math.sin(q);
      K.gl(
        'ala',
        A.x + Math.cos(q) * R,
        A.y + Z * R * 0.7 + Math.sin(t * 20 + i) * 5,
        6 * K.env(0.03, 1.4),
        q,
        'bicho',
        1,
        Z < 0,
      );
    }
    K.lz('A', 'bicho', 120, K.env(0.03, 1.4));
  }),
  guts: ofAbility(1.5, 5056, [[0.02, 'typeFighting']], () => {
    K.dk(0.45);
    K.tint('A', 'veneno', 0.5, 0, 0.4);
    K.size('A', 1.12, 0.3, 1.35);
    K.aura('rojo', { t0: 0.3, t1: 1.45, size: 16, n: 34 });
    K.hit(0.32, 'rojo', { w: 'A', n: 0, star: 44, ring: 90, sp: 14, shake: 5 });
    K.icon('puno', 'rojo', 0.5, 1.4, { w: 'A', r: 15, dy: -86, q: -1.57 });
  }),
  hustle: ofAbility(
    1.3,
    5255,
    [
      [0.02, 'typeFighting'],
      [0.3, 'statRise'],
    ],
    () => {
      K.hop(0.02, 0.22, 14);
      K.hop(0.26, 0.46, 14);
      K.hop(0.5, 0.7, 14);
      K.aura('oro', { t0: 0.05, t1: 1.2, n: 22 });
      K.orbit('puno', 'oro', { n: 2, R: 62, r: 11, t0: 0.1, t1: 1.2 });
    },
  ),
  adaptability: ofAbility(1.4, 5578, [[0.02, 'charge']], (t, _s, A) => {
    K.dk(0.35);
    (['rojo', 'agua', 'planta', 'oro', 'veneno'] as const).forEach((k, i) => {
      const q = (i / 5) * TAU + t * 5,
        R = 74 * (1 - inn(span(t, 0.5, 0.8)));
      if (t < 0.82)
        K.gl(
          'gema',
          A.x + Math.cos(q) * R,
          A.y + Math.sin(q) * R * 0.7,
          12 * span(t, 0.02, 0.2),
          0,
          k,
        );
      K.tint('A', k, 0.5, 0.75 + i * 0.08, 0.87 + i * 0.08);
    });
    K.hit(0.8, 'luz', { w: 'A', n: 0, star: 40, ring: 90, sp: 18, shake: 1 });
  }),
  technician: ofAbility(1.3, 5653, [[0.02, 'typeSteel']], (t, _s, A) => {
    const top = A.y + K.lower(A.y, 92 + 11 * 1.2);
    for (const [x, y, R, d] of [
      [-34, -76, 16, 1],
      [-8, -92, 11, -1.4],
    ]) {
      const q = K.env(0.03, 1.2);
      K.gl('cadena', A.x + x, top + y, R * q, 0, 'metal');
      for (let i = 0; i < 8; i++) {
        const w = (i / 8) * TAU + t * 5 * d;
        K.ln(
          [
            [A.x + x + Math.cos(w) * R * 0.85, top + y + Math.sin(w) * R * 0.85],
            [A.x + x + Math.cos(w) * R * 1.2, top + y + Math.sin(w) * R * 1.2],
          ],
          4 * q,
          'metal',
        );
      }
    }
    K.icon('diana', 'oro', 0.4, 1.2, { w: 'A', r: 12, dx: 32, dy: top - A.y - 80 });
  }),
  'iron-fist': ofAbility(1.3, 5759, [[0.02, 'typeSteel']], () => {
    K.dk(0.3);
    K.icon('puno', 'metal', 0.03, 1.2, { w: 'A', r: 26, dy: -20 });
    K.hit(0.35, 'metal', {
      w: [K.pos('A')[0], K.pos('A')[1] - 20],
      n: 0,
      star: 40,
      ring: 70,
      sp: 18,
      shake: 4,
    });
  }),
  reckless: ofAbility(1.3, 5865, [[0.02, 'typeDragon']], (_t, _s, A) => {
    K.dk(0.35);
    K.lean(0.02, 0.5, -0.3);
    K.winds('rojo', { n: 5, t0: 0.1, t1: 1, w: 3, amp: 0, len: 0.25, y0: A.y - 50, y1: A.foot });
    K.aura('lucha', { t0: 0.1, t1: 1.2, size: 14, n: 28 });
    K.icon('aviso', 'rojo', 0.4, 1.1, { w: 'A', r: 14, dy: -84 });
  }),
  'sheer-force': ofAbility(1.4, 6095, [[0.02, 'quake']], () => {
    K.dk(0.5);
    K.quake(0.1, 0.9, 4);
    K.cracks('roca', 0.15, 1.3, { w: 'A', L: 100 });
    K.shots('piedra', 'roca', {
      w: [K.pos('A')[0], K.pos('A')[1] + 50],
      to: [K.pos('A')[0], K.pos('A')[1] - 40],
      n: 9,
      t0: 0.15,
      gap: 0.03,
      fl: 0.7,
      spr: 150,
      arc: 40,
      r: 7,
      spin: 4,
      pop: 0,
    });
    K.aura('lucha', { t0: 0.2, t1: 1.35, size: 16, n: 32 });
  }),
  analytic: ofAbility(1.4, 6139, [[0.02, 'typePsychic']], (t, _s, _A, D) => {
    K.dk(0.5);
    const q = K.env(0.03, 1.3);
    for (let i = 0; i < 5; i++) {
      K.ln(
        [
          [D.x - 56 + i * 28, D.y - 56],
          [D.x - 56 + i * 28, D.y + 56],
        ],
        1.6,
        'aural',
        0.7 * q,
      );
      K.ln(
        [
          [D.x - 56, D.y - 56 + i * 28],
          [D.x + 56, D.y - 56 + i * 28],
        ],
        1.6,
        'aural',
        0.7 * q,
      );
    }
    K.gl(
      'diana',
      D.x + 40 * Math.cos(t * 6) * (1 - span(t, 0.6, 0.8)),
      D.y + 40 * Math.sin(t * 8) * (1 - span(t, 0.6, 0.8)),
      16 * q,
      0,
      'rojo',
    );
    K.icon('reloj', 'aural', 0.05, 1.3, { w: 'A', r: 12, dy: -84, spin: 2 });
  }),
  rivalry: ofAbility(1.4, 6245, [[0.02, 'typeElectric']], (_t, _s, A, D) => {
    K.dk(0.5);
    for (const w of ['A', 'D'] as const) {
      const [x, y] = K.pos(w);
      K.aura(w === 'A' ? 'rojo' : 'aural', { w, t0: 0.03, t1: 1.3, n: 22 });
      K.icon('ojo', w === 'A' ? 'rojo' : 'aural', 0.05, 1.2, { w, r: 13, dy: -74 });
    }
    const X = (A.x + D.x) / 2,
      Y = (A.y + D.y) / 2;
    K.crackle(0.3, 1.2, { w: [X, Y], n: 5, R: 34 });
    K.hit(0.35, 'oro', { w: [X, Y], n: 0, star: 34, ring: 50, sp: 12, shake: 2 });
  }),
  sniper: ofAbility(
    1.3,
    6351,
    [
      [0.02, 'typeDark'],
      [0.6, 'impact'],
    ],
    (t, _s, A, D) => {
      K.dk(0.65);
      const u = soft(span(t, 0.03, 0.4)),
        q = K.env(0.02, 1.2);
      sight(D.x, D.y, mix(80, 34, u));
      K.ln(
        [
          [A.mx, A.my],
          [D.x, D.y],
        ],
        1.8,
        'rojo',
        q * u,
      );
      K.hit(0.6, 'rojo', { n: 0, star: 40, ring: 60, sp: 16, push: 6, shake: 4 });
      function sight(x: number, y: number, R: number): void {
        K.ln(
          Array.from({ length: 25 }, (_, i) => [
            x + Math.cos((i / 24) * TAU) * R,
            y + Math.sin((i / 24) * TAU) * R,
          ]),
          3.4 * q,
          'rojo',
        );
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ])
          K.ln(
            [
              [x + dx * R * 0.4, y + dy * R * 0.4],
              [x + dx * R * 1.25, y + dy * R * 1.25],
            ],
            2.6 * q,
            'rojo',
          );
      }
    },
  ),
  'tinted-lens': ofAbility(1.3, 6643, [[0.02, 'typePsychic']], (_t, _s, A, D) => {
    K.dk(0.4);
    for (const k of [-1, 1])
      K.icon('cadena', k < 0 ? 'rosa' : 'aural', 0.03, 1.2, {
        w: 'A',
        r: 17,
        dx: k * 19,
        dy: -74,
      });
    (['rojo', 'oro', 'cura', 'aural', 'rosa'] as const).forEach((k, i) =>
      K.ln(
        [
          [A.mx, A.my],
          [D.x, D.y + (i - 2) * 16],
        ],
        3.4,
        k,
        K.env(0.35, 1.15) * 0.8,
      ),
    );
    K.tint('D', 'rosa', 0.4, 0.5, 1.2);
  }),
  'skill-link': ofAbility(1.4, 6749, [[0.02, 'typeSteel']], () => {
    const [x, y] = K.pos('A'),
      top = y + K.lower(y, 80 + 13 * 1.35);
    [0, 1, 2, 3, 4].forEach((i) => {
      K.icon('eslabon', 'oro', 0.05 + i * 0.11, 1.3, { w: 'A', r: 13, dx: (i - 2) * 24, dy: -80 });
      K.hit(0.08 + i * 0.11, 'oro', {
        w: [x + (i - 2) * 24, top - 80],
        n: 0,
        star: 14,
        ring: 22,
        sp: 4,
        shake: 0,
      });
    });
  }),
  'solar-power': ofAbility(
    1.5,
    6917,
    [
      [0.02, 'typeFire'],
      [0.7, 'statRise'],
    ],
    (_t, _s, A) => {
      K.dk(0.2);
      for (let i = 0; i < 5; i++)
        K.ln(
          [
            [A.x - 70 + i * 35, -10],
            [A.x, A.y],
          ],
          4,
          'oro',
          K.env(0.03, 1.3) * 0.55,
          1,
        );
      K.aura('oro', { t0: 0.1, t1: 1.45, size: 16, n: 34 });
      rises(1, 'rosa', 0.7, 1.42);
    },
  ),
  'sand-force': ofAbility(
    1.5,
    7023,
    [
      [0.02, 'typeRock'],
      [0.2, 'statRise'],
    ],
    () => {
      K.dk(0.25);
      K.tornado('arena', { w: 'A', t0: 0.02, t1: 1.4, R0: 58, R1: 74, n: 54, r: 5, turns: 2.2 });
      K.orbit('piedra', 'roca', { n: 4, R: 66, r: 10, spin: 4, t0: 0.1, t1: 1.4 });
    },
  ),
} satisfies Record<string, OwnMove>;
