import type { OwnMove } from '../frame';
import { TAU, mix, out, soft, span } from '../maths';
import { K, ofAbility } from '../pieces';
import { SCENERIES } from '../scenery';
import { X } from '../shortcuts';
import { emblem, rejects, rises } from './signs';

/** The abilities that come with the Pokémon of generation 2, none of them in the game yet */
export default {
  contrary: ofAbility(1.4, 4906, [[0.03, 'typeGrass']], (t, s, A) => {
    K.dk(0.25);
    const top = A.y + K.lower(A.y, 84 + 38);
    const Q = Math.PI * soft(span(t, 0.35, 0.75));
    for (const k of [-1, 1])
      K.gl(
        'flecha',
        A.x + k * 18,
        top - 84,
        15 * K.env(0.05, 1.3),
        Q + (k > 0 ? Math.PI : 0),
        k > 0 === Q < 1.57 ? 'aural' : 'cura',
      );
    K.ln(X.arc(A.x, top - 84, 38, Q, Q + 2.4), 4 * K.env(0.2, 1.1), 'psi');
    s.a.rot = 0.1 * Math.sin(t * 8) * K.env(0.05, 1.2);
  }),
  drizzle: ofAbility(2, 217, [[0.03, 'typeWater']], (t) => {
    K.sky(SCENERIES.rain, out(span(t, 0.3, 1.9)));
    K.aura('agua', { t0: 0.02, t1: 0.9, n: 24 });
    K.rings('agua', { t0: 0.1, n: 2, R1: 170 });
  }),
  'honey-gather': ofAbility(1.4, 4345, [[0.03, 'typeBug']], (t, _s, A) => {
    const w = K.env(0.05, 1.3);
    const top = A.y + K.lower(A.y, 80 + 22 + 7);
    K.ln(
      [
        [A.x - 13, top - 80],
        [A.x + 13, top - 80],
      ],
      25 * w,
      'oro',
    );
    K.ln(
      [
        [A.x - 15, top - 96],
        [A.x + 15, top - 96],
      ],
      6 * w,
      'lodo',
    );
    for (let i = 0; i < 6; i++)
      K.gl(
        'ala',
        A.x + Math.cos(i + t * 6) * 50,
        top - 80 + Math.sin(i * 2 + t * 6) * 22,
        7 * w,
        Math.sin(t * 40) * 0.6,
        'bicho',
      );
    K.rain('gota', 'oro', {
      w: [A.x, top],
      t0: 0.4,
      t1: 0.9,
      n: 5,
      r: 7,
      W: 30,
      h: 0,
      slant: 0,
      pop: 0,
    });
  }),
  'huge-power': ofAbility(
    1.5,
    1269,
    [
      [0.05, 'quake'],
      [0.3, 'statRiseHigh'],
    ],
    () => {
      K.dk(0.45);
      K.size('A', 1.22, 0.1, 1.4);
      K.icon('puno', 'lucha', 0.2, 1.4, { w: 'A', r: 26, dy: -92, q: -1.57 });
      K.quake(0.2, 0.7, 5);
      K.aura('lucha', { t0: 0.1, t1: 1.4, size: 16, n: 34 });
    },
  ),
  'light-metal': ofAbility(1.3, 5410, [[0.03, 'typeSteel']], (_t, s, A) => {
    s.a.y -= 18 * K.env(0.1, 1.2, 0.3, 0.3);
    K.tint('A', 'metal', 0.4, 0.05, 1.1, 3);
    K.rise('pluma', 'metal', { n: 9, t0: 0.05, t1: 1.25, r: 9, spin: 2 });
    K.rings('viento', { w: [A.x, A.foot], t0: 0.1, n: 2, sq: 0.3 });
  }),
  'magic-bounce': ofAbility(
    1.4,
    6400,
    [
      [0.02, 'barrier'],
      [0.39, 'holdBack'],
    ],
    (_t, _s, A, _D, z) => {
      K.dk(0.45);
      K.wall('psi', 0.02, 1.2, { k: 'gema', rows: 1, d: 58, r: 19 });
      K.shots('bola', 'oscuro', {
        w: 'D',
        to: [A.x + z * 58, A.y],
        n: 1,
        t0: 0.1,
        fl: 0.28,
        r: 13,
        spr: 0,
        pop: 0,
      });
      K.shots('bola', 'rosa', {
        w: [A.x + z * 58, A.y],
        to: 'D',
        n: 1,
        t0: 0.4,
        fl: 0.3,
        r: 15,
        spr: 0,
      });
      K.hit(0.39, 'rosa', { w: [A.x + z * 58, A.y], n: 0, star: 34, ring: 70, push: 0, shake: 1 });
    },
  ),
  'magma-armor': ofAbility(
    1.4,
    1437,
    [
      [0.03, 'typeGround'],
      [0.55, 'locked'],
    ],
    (_t, _s, A) => {
      K.dk(0.35);
      for (let i = 0; i < 9; i++)
        K.gl(
          'hexa',
          A.x + ((i % 3) - 1) * 32,
          A.y - 34 + ((i / 3) | 0) * 34,
          18 * K.env(0.05 + i * 0.02, 1.2),
          0.52,
          i % 2 ? 'lucha' : 'lodo',
          0.8,
        );
      K.aura('n', { t0: 0.1, t1: 1.3, n: 22 });
      rejects('copo', 'hielo', 0.35, 0.85);
    },
  ),
  moody: ofAbility(1.6, 5772, [[0.03, 'typeNormal']], (t, s, A) => {
    const i = Math.floor(t * 9) % 5,
      spinning = t < 0.75;
    const top = A.y + K.lower(A.y, 84 + 16);
    for (let k = 0; k < 5; k++)
      K.gl(
        'flecha',
        A.x + (k - 2) * 21,
        top - 84,
        (spinning ? (k === i ? 13 : 8) : k === 1 ? 16 : k === 3 ? 12 : 5) * K.env(0.04, 1.52),
        !spinning && k === 3 ? Math.PI : 0,
        spinning ? 'luz' : k === 1 ? 'cura' : k === 3 ? 'rojo' : 'luz',
        spinning || k === 1 || k === 3 ? 1 : 0.4,
      );
    s.a.rot = Math.sin(t * 12) * 0.1 * K.env(0.05, 0.8);
  }),
  pickpocket: ofAbility(1.4, 4831, [[0.03, 'charge']], () => {
    K.dk(0.35);
    K.ghosts(0.1, 0.7, 3, 18, 'oscuro');
    K.strike('mano', 'oscuro', 0.2, 0.42, { r: 20, dist: 90, hold: 0.06 });
    K.drain('oro', { k: 'bayas', n: 1, t0: 0.44, t1: 0.48, r: 14, arc: 40 });
    K.rings('oro', { t0: 0.96, n: 1, R1: 60 });
  }),
  plus: ofAbility(
    1.2,
    1631,
    [
      [0.03, 'typeFighting'],
      [0.6, 'statRise'],
    ],
    () => {
      K.dk(0.3);
      emblem('mas', 'rojo', 0.03, 1.15, { r: 24, mode: 'beat' });
      K.crackle(0.05, 1.1, { w: 'A', n: 5, R: 50 });
      rises(1, 'rosa', 0.6, 1.12);
    },
  ),
  prankster: ofAbility(1.3, 6581, [[0.03, 'typeFairy']], () => {
    K.hop(0.04, 0.26, 18);
    K.spin(0.26, 0.52, 1);
    emblem('mascara', 'rosa', 0.05, 1.2, { r: 19, mode: 'shake' });
    K.orbit('estrella', 'oro', { n: 5, R: 58, r: 8, spd: 8, t0: 0.2, t1: 1.2 });
  }),
  'sand-stream': ofAbility(2, 1574, [[0.03, 'typeGround']], (t) => {
    K.sky(SCENERIES.sandstorm, out(span(t, 0.3, 1.9)));
    K.tornado('arena', { w: 'A', t0: 0.02, t1: 1.1, R0: 40, R1: 74, n: 44, r: 5 });
  }),
  'sap-sipper': ofAbility(
    1.4,
    6475,
    [
      [0.03, 'typeGrass'],
      [0.32, 'volley'],
      [0.44, 'volley'],
      [0.75, 'statRise'],
    ],
    () => {
      K.shots('hoja', 'planta', {
        w: 'D',
        to: 'M',
        n: 8,
        t0: 0.02,
        gap: 0.04,
        fl: 0.3,
        r: 11,
        spin: 6,
        pop: 0,
        spr: 20,
      });
      for (const T of [0.4, 0.55, 0.7]) K.hop(T, T + 0.12, 4);
      K.tint('A', 'planta', 0.5, 0.4, 1);
      rises(1, 'rojo', 0.75, 1.32);
    },
  ),
  'shadow-tag': ofAbility(1.6, 858, [[0.03, 'typeDark']], (t, _s, A, D) => {
    K.dk(0.6);
    const u = out(span(t, 0.1, 0.7));
    K.ln(
      [
        [A.x, A.foot],
        [mix(A.x, D.x, u), mix(A.foot, D.foot, u)],
      ],
      17 * (1 - span(t, 1.3, 1.5)),
      'oscuro',
      1,
      1,
    );
    if (u > 0.95)
      for (let i = 0; i < 12; i++)
        K.F(
          D.x + Math.cos((i / 12) * TAU) * 58,
          D.foot + Math.sin((i / 12) * TAU) * 15,
          11 * K.env(0.6, 1.5),
          0.3,
          'oscuro',
          Math.sin((i / 12) * TAU) < 0 ? 1 : 0,
        );
    K.icon('eslabon', 'sombra', 0.75, 1.52, { r: 15, dy: 34 });
  }),
  'speed-boost': ofAbility(
    1.2,
    478,
    [
      [0.03, 'barrier'],
      [0.5, 'statRise'],
    ],
    (_t, _s, A) => {
      K.winds('aural', { n: 7, t0: 0.02, t1: 1, w: 3, amp: 0, len: 0.2, y0: A.y - 50, y1: A.foot });
      K.ghosts(0.1, 1.1, 4, 15, 'aural');
      rises(1, 'aural', 0.5, 1.15);
    },
  ),
  'suction-cups': ofAbility(1.3, 783, [[0.03, 'typeFairy']], (t, _s, A) => {
    for (let i = 0; i < 5; i++) {
      K.gl(
        'cadena',
        A.x + (i - 2) * 26,
        A.foot - 4,
        12 * out(span(t, 0.05 + i * 0.05, 0.25 + i * 0.05)) * (1 - span(t, 1, 1.2)),
        0,
        'rosa',
      );
      K.rings('rosa', {
        w: [A.x + (i - 2) * 26, A.foot - 4],
        t0: 0.1 + i * 0.05,
        n: 1,
        R1: 22,
        sq: 0.4,
      });
    }
    K.winds('viento', { t0: 0.3, t1: 1.1, n: 3, back: 1, w: 2 });
    K.lean(0.35, 1, -0.12);
  }),
  'super-luck': ofAbility(1.4, 3598, [[0.03, 'typeGrass']], (_t, _s, A) => {
    K.dk(0.2);
    const down = K.lower(A.y, 84 + 12 + 12);
    for (let i = 0; i < 4; i++)
      K.gl(
        'corazon',
        A.x + Math.cos(i * 1.57 + 0.785) * 12,
        A.y + down - 84 + Math.sin(i * 1.57 + 0.785) * 12,
        12 * K.env(0.04, 1.3),
        i * 1.57 + 2.356,
        'cura',
      );
    K.rise('brillo', 'oro', { n: 9, t0: 0.1, t1: 1.35, r: 8 });
    K.icon('diana', 'rojo', 0.6, 1.3, { w: 'A', r: 12, dx: 38, dy: down - 78 });
  }),
  telepathy: ofAbility(1.4, 5759, [[0.03, 'typeFairy']], (t, s, A, _D, z) => {
    K.dk(0.35);
    K.rings('psi', { w: [A.x, A.y - 50], t0: 0.05, n: 4, gap: 0.16, R1: 70 });
    for (const k of [-1, 1])
      K.ln(
        Array.from({ length: 9 }, (_, i) => [
          A.x + k * (24 + i * 9),
          A.y - 60 + Math.sin(i * 1.3 - t * 14) * 9,
        ]),
        3 * K.env(0.1, 1.3),
        'rosa',
      );
    s.a.x -= z * 24 * Math.sin(Math.PI * span(t, 0.5, 0.9));
  }),
} satisfies Record<string, OwnMove>;
