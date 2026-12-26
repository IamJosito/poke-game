import type { OwnMove } from '../frame';
import { TAU, cl, out, span } from '../maths';
import { K, ofAbility } from '../pieces';
import { X } from '../shortcuts';
import { emblem, rejects, rises, strikesBack } from './signs';

/** The abilities that come with the Pokémon of generation 3, none of them in the game yet */
export default {
  'air-lock': ofAbility(1.6, 2440, [[0.03, 'typeFlying']], (_t, s) => {
    K.rings('viento', { t0: 0.1, n: 4, R1: 300, len: 0.8, sq: 0.6 });
    for (const k of [-1, 1])
      K.winds('viento', {
        t0: 0.1,
        t1: 1.3,
        n: 5,
        w: 3,
        back: k < 0 ? 1 : 0,
        y0: 14,
        y1: (110 * s.h) / 238,
      });
    emblem('candado', 'viento', 0.3, 1.5);
  }),
  'color-change': ofAbility(1.4, 646, [[0.03, 'typePsychic']], (t, _s, A) => {
    K.dk(0.2);
    const k = (['rojo', 'oro', 'cura', 'aural', 'psi'] as const)[
      Math.floor(cl(span(t, 0.1, 1.2) * 5, 0, 4.9))
    ];
    K.tint('A', k, 0.6, 0.05, 1.35);
    K.ln(
      [
        [A.x - 60, A.foot - 130 * ((t * 1.6) % 1)],
        [A.x + 60, A.foot - 130 * ((t * 1.6) % 1)],
      ],
      5 * K.env(0.05, 1.3),
      k,
    );
  }),
  forecast: ofAbility(1.6, 2029, [[0.03, 'typeIce']], (t, s, A) => {
    const i = Math.min(2, Math.floor(span(t, 0.05, 1.4) * 3)),
      q = K.env(0.03, 1.5);
    const top = A.y + K.lower(A.y, 90 + 15 * 1.95);
    if (i === 0) s.front.sun.push([A.x, top - 90, 15 * q, 1, t]);
    else K.gl(i === 1 ? 'gota' : 'copo', A.x, top - 90, 21 * q, 0, i === 1 ? 'agua' : 'hielo');
    K.tint('A', (['lucha', 'agua', 'hielo'] as const)[i], 0.45, 0.05, 1.5, 3);
    K.rings((['lucha', 'agua', 'hielo'] as const)[i], { t0: 0.05 + i * 0.45, n: 1 });
  }),
  'heavy-metal': ofAbility(
    1.3,
    5273,
    [
      [0.03, 'typeSteel'],
      [0.32, 'quake'],
    ],
    (_t, _s, A) => {
      K.size('A', 1.16, 0.05, 1.2);
      K.tint('A', 'metal', 0.6, 0.05, 1.15);
      K.hop(0.05, 0.3, 16);
      K.hit(0.32, 'metal', { w: [A.x, A.foot - 4], n: 0, star: 0, ring: 100, push: 0, shake: 9 });
      K.cracks('lodo', 0.32, 1.1, { w: 'A', L: 90 });
    },
  ),
  minus: ofAbility(
    1.2,
    1799,
    [
      [0.03, 'typeFairy'],
      [0.6, 'statRise'],
    ],
    (_t, _s, A) => {
      K.dk(0.3);
      const top = A.y + K.lower(A.y, 82 + 13);
      K.ln(
        [
          [A.x - 20, top - 82],
          [A.x + 20, top - 82],
        ],
        13 * K.env(0.03, 1.15),
        'aural',
      );
      K.crackle(0.05, 1.1, { w: 'A', n: 5, R: 50 });
      rises(1, 'rosa', 0.6, 1.12);
    },
  ),
  normalize: ofAbility(
    1.4,
    3156,
    [
      [0.03, 'typeNormal'],
      [0.76, 'holdBack'],
    ],
    (t, _s, A) => {
      K.dk(0.2);
      (['rojo', 'agua', 'planta', 'elec', 'psi', 'dragon'] as const).forEach((q, i) => {
        const Q = (i / 6) * TAU + t * 3,
          u = span(t, 0.1, 0.75);
        if (u < 1)
          K.gl(
            'bola',
            A.x + Math.cos(Q) * 66 * (1 - u),
            A.y + Math.sin(Q) * 50 * (1 - u),
            10,
            0,
            u > 0.5 ? 'luz' : q,
          );
      });
      K.hit(0.76, 'luz', { w: 'A', n: 0, star: 40, ring: 90, push: 0, shake: 1, sp: 16 });
      K.tint('A', 'luz', 0.4, 0.7, 1.35, 3);
    },
  ),
  'poison-heal': ofAbility(
    1.5,
    3081,
    [
      [0.03, 'typePoison'],
      [0.6, 'healing'],
    ],
    () => {
      K.rise('burbuja', 'veneno', { t0: 0, t1: 0.8, n: 12, r: 8, life: 0.5 });
      K.tint('A', 'veneno', 0.5, 0, 0.7);
      K.heal(0.6, 1.45);
    },
  ),
  protean: ofAbility(1.4, 7752, [[0.03, 'typeFighting']], (t, _s, A) => {
    K.dk(0.3);
    (['rojo', 'oro', 'cura', 'aural', 'psi'] as const).forEach((q, i) =>
      K.ln(
        X.arc(A.x, A.foot - 14 - i * 24, 54, t * 7 + i, t * 7 + i + 4.4, 0.26),
        6 * K.env(0.05 + i * 0.04, 1.2),
        q,
      ),
    );
    K.tint(
      'A',
      (['rojo', 'oro', 'cura', 'aural', 'psi'] as const)[Math.floor(t * 8) % 5],
      0.5,
      0.1,
      1.2,
    );
  }),
  'pure-power': ofAbility(
    1.5,
    2365,
    [
      [0.05, 'typePsychic'],
      [0.3, 'statRiseHigh'],
    ],
    (_t, s) => {
      K.dk(0.5);
      s.a.y -= 12 * K.env(0.1, 1.4, 0.3, 0.3);
      K.icon('espiral', 'psi', 0.05, 1.4, { w: 'A', r: 21, dy: -88, spin: 3 });
      K.aura('psi', { t0: 0.1, t1: 1.45, size: 15, n: 32 });
      K.rings('psi', { t0: 0.4, n: 3 });
    },
  ),
  'rough-skin': ofAbility(
    1.2,
    995,
    [
      [0.03, 'typeRock'],
      [0.12, 'holdBack'],
      [0.35, 'impact'],
    ],
    (_t, _s, A) => {
      for (let i = 0; i < 12; i++) {
        const q = (i / 12) * TAU;
        K.gl(
          'colmillo',
          A.x + Math.cos(q) * 54,
          A.y + Math.sin(q) * 52,
          13 * K.env(0.03, 0.95),
          q - 1.57,
          'roca',
        );
      }
      strikesBack('roca');
    },
  ),
  simple: ofAbility(
    1.3,
    2789,
    [
      [0.03, 'typeGrass'],
      [0.1, 'statRiseHigh'],
    ],
    () => {
      for (const k of [-1, 1]) {
        K.icon('flecha', 'cura', 0.1, 0.6, { w: 'A', r: 10, dx: 0, dy: -82 });
        K.icon('flecha', 'cura', 0.5, 1.22, { w: 'A', r: 15, dx: k * 16, dy: -86 });
      }
      K.rings('cura', { t0: 0.5, n: 2 });
      K.lean(0.05, 0.5, 0.14);
    },
  ),
  'solid-rock': ofAbility(
    1.3,
    4009,
    [
      [0.03, 'typeRock'],
      [0.35, 'impact'],
    ],
    (t, _s, A, _D, z) => {
      for (let i = 0; i < 6; i++)
        K.gl(
          'piedra',
          A.x + z * 46 + (i % 2) * z * 24,
          A.foot - 18 - ((i / 2) | 0) * 40,
          25 * out(span(t, 0.03 + i * 0.03, 0.2 + i * 0.03)) * (1 - span(t, 1.05, 1.2)),
          i,
          'roca',
          1,
          i % 2,
        );
      K.hit(0.35, 'roca', { w: [A.x + z * 70, A.y], n: 6, star: 34, ring: 40, push: 0 });
    },
  ),
  stall: ofAbility(1.4, 3169, [[0.03, 'typeGround']], (t, s) => {
    emblem('reloj', 'lodo', 0.05, 1.35, { r: 22, spin: 0.8 });
    s.a.x += Math.sin(t * 3) * 6 * K.env(0.05, 1.3);
  }),
  'storm-drain': ofAbility(
    1.4,
    3903,
    [
      [0.03, 'typeWater'],
      [0.75, 'statRise'],
    ],
    (t, _s, A) => {
      K.dk(0.3);
      for (let i = 0; i < 40; i++) {
        const f = (t * 1.4 + i / 40) % 1,
          q = i * 2.4 + f * 7;
        K.F(
          A.x + Math.cos(q) * 130 * (1 - f),
          A.foot - 8 + Math.sin(q) * 34 * (1 - f),
          9 * K.env(0.02, 0.95),
          0.2,
          'agua',
          Math.sin(q) < 0 ? 1 : 0,
        );
      }
      rises(1, 'rosa', 0.75, 1.35);
    },
  ),
  'toxic-boost': ofAbility(1.5, 5547, [[0.03, 'typePoison']], () => {
    K.dk(0.5);
    K.aura('veneno', { t0: 0.02, t1: 1.45, size: 17, n: 38, h: 1.5 });
    K.icon('puno', 'veneno', 0.2, 1.4, { w: 'A', r: 19, dy: -86 });
    K.size('A', 1.08, 0.2, 1.4);
  }),
  truant: ofAbility(1.5, 1556, [[0.1, 'doze']], (_t, s, A, _D, z) => {
    s.a.rot = -z * 0.25 * K.env(0.1, 1.4, 0.4, 0.25);
    s.a.y += 7 * K.env(0.1, 1.4, 0.4, 0.25);
    const top = A.y + K.lower(A.y, 72 + 12 + 6);
    for (let i = 0; i < 3; i++)
      K.gl(
        'bola',
        A.x + z * 24 + i * 13,
        top - 72 - i * 6,
        4 + i,
        0,
        'luz',
        K.env(0.2 + i * 0.12, 1.4),
      );
    K.clouds('luz', { w: [A.mx, A.my], t0: 0.8, t1: 1.45, n: 3, W: 30, H: 10, r: 8 });
  }),
  'white-smoke': ofAbility(
    1.4,
    2259,
    [
      [0.03, 'barrier'],
      [0.5, 'locked'],
    ],
    () => {
      K.clouds('luz', { w: 'A', t0: 0.02, t1: 1.35, n: 14, W: 130, H: 100, r: 15 });
      rejects('flecha', 'aural', 0.3, 0.85);
    },
  ),
  'wind-rider': ofAbility(
    1.4,
    22093,
    [
      [0.03, 'typeFlying'],
      [0.7, 'statRise'],
    ],
    (t, s, A) => {
      K.winds('viento', { n: 8, t0: 0.02, t1: 1.1, w: 3 });
      s.a.y -= 24 * K.env(0.1, 1.3, 0.3, 0.3);
      s.a.rot = Math.sin(t * 6) * 0.12 * K.env(0.1, 1.3);
      for (let i = 0; i < 3; i++)
        K.pf(A.x + (i - 1) * 26, A.foot - 14, 14 * K.env(0.1, 1.3), 1, 'viento');
      rises(1, 'rojo', 0.7, 1.32);
    },
  ),
  'wonder-guard': ofAbility(1.6, 1194, [[0.03, 'charge']], (t, s, A, _D, z) => {
    K.dk(0.6);
    s.front.dome.push([A.x, A.y + 4, A.h * 0.7, K.env(0.05, 1.5), cl(span(t, 0.4, 1)), 1, z]);
    for (let i = 0; i < 6; i++)
      K.gl(
        'brillo',
        A.x + Math.cos(i * 1.05 + t) * 72,
        A.y + Math.sin(i * 1.05 + t) * 66,
        11 * K.env(0.2, 1.5),
        0,
        'oro',
      );
  }),
} satisfies Record<string, OwnMove>;
