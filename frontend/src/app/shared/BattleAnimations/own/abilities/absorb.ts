import type { OwnMove } from '../frame';
import { TAU, rnd } from '../maths';
import { K, ofAbility } from '../pieces';
import { rejects, rises } from './signs';

/** The moves an ability takes, turned into light of their colour */
export default {
  'volt-absorb': ofAbility(
    1.4,
    2122,
    [
      [0.02, 'typeElectric'],
      [0.6, 'healing'],
    ],
    () => {
      K.dk(0.4);
      K.crackle(0.02, 0.5, { w: 'A', n: 7, R: 64 });
      K.rings('elec', { t0: 0.1, n: 3, R0: 100, R1: 14, gap: 0.12, len: 0.4 });
      K.tint('A', 'elec', 0.6, 0.4, 0.9);
      K.heal(0.6, 1.35, 'A', 'elec');
    },
  ),
  'water-absorb': ofAbility(
    1.4,
    2290,
    [
      [0.02, 'typeWater'],
      [0.55, 'healing'],
    ],
    (t, _s, A) => {
      K.dk(0.2);
      for (let i = 0; i < 26; i++) {
        const u = (t - rnd(i) * 0.3) / 0.5,
          q = rnd(i + 3) * TAU,
          R = 110 * (1 - u);
        if (u > 0 && u < 1)
          K.F(
            A.x + Math.cos(q + u * 3) * R,
            A.y + Math.sin(q + u * 3) * R * 0.8,
            9 * (1 - u * 0.5),
            u * 0.4,
            'agua',
          );
      }
      K.tint('A', 'agua', 0.5, 0.4, 1);
      K.heal(0.55, 1.35, 'A', 'agua');
    },
  ),
  'dry-skin': ofAbility(
    1.4,
    2303,
    [
      [0.02, 'typeWater'],
      [0.55, 'healing'],
    ],
    () => {
      K.rain('gota', 'agua', {
        w: 'A',
        t0: 0.02,
        t1: 0.5,
        n: 14,
        r: 6,
        W: 100,
        slant: 0,
        h: 60,
        fl: 0.3,
      });
      K.tint('A', 'arena', 0.55, 0, 0.55);
      K.tint('A', 'agua', 0.4, 0.5, 1.3);
      K.heal(0.55, 1.35, 'A', 'agua');
    },
  ),
  'flash-fire': ofAbility(
    1.5,
    2502,
    [
      [0.02, 'typeFire'],
      [0.5, 'statRise'],
    ],
    (t, _s, A) => {
      K.dk(0.4);
      for (let i = 0; i < 26; i++) {
        const u = (t - rnd(i) * 0.3) / 0.5,
          q = rnd(i + 3) * TAU,
          R = 120 * (1 - u);
        if (u > 0 && u < 1)
          K.F(
            A.x + Math.cos(q + u * 2) * R,
            A.y + Math.sin(q + u * 2) * R * 0.8,
            13 * (1 - u * 0.4),
            u * 0.5,
          );
      }
      K.aura('n', { t0: 0.5, t1: 1.45, size: 17, n: 38, h: 1.5 });
      K.flash(0.5, 0.15);
    },
  ),
  'lightning-rod': ofAbility(
    1.5,
    2732,
    [
      [0.02, 'typeElectric'],
      [0.7, 'statRise'],
    ],
    (_t, _s, A) => {
      K.dk(0.5);
      const top = A.y + K.lower(A.y, 104);
      K.ln(
        [
          [A.x, top - 50],
          [A.x, top - 104],
        ],
        4,
        'metal',
        K.env(0.02, 1.2, 0.1, 0.2),
      );
      K.bolt(0.32, { to: [A.x, top - 104], w: 6, len: 0.34, ring: 0 });
      K.crackle(0.36, 1, { w: 'A', n: 6, R: 50 });
      rises(1, 'elec', 0.7, 1.42);
    },
  ),
  levitate: ofAbility(1.4, 2714, [[0.02, 'typeFlying']], (t, s, A) => {
    s.a.y -= 26 * K.env(0.05, 1.35, 0.3, 0.3);
    for (let i = 0; i < 3; i++) {
      const u = (t * 1.4 + i / 3) % 1;
      s.back.ring.push([
        A.x,
        A.foot - 2 - u * 22,
        54 * (1 - u * 0.4),
        0.24,
        (1 - u) * K.env(0.05, 1.3),
        'viento',
      ]);
    }
    K.rise('pluma', 'viento', { n: 5, t0: 0.1, t1: 1.35, r: 7 });
  }),
  soundproof: ofAbility(
    1.3,
    2913,
    [
      [0.02, 'barrier'],
      [0.3, 'locked'],
    ],
    (_t, _s, A, _D, z) => {
      K.waves('rosa', { w: 'D', to: [A.x + z * 70, A.y], t0: 0.02, n: 4, gap: 0.1, len: 0.3 });
      K.wall('metal', 0.02, 1.2, { k: 'hexa', rows: 1, r: 18, d: 58 });
      rejects('nota', 'rosa', 0.3);
    },
  ),
  overcoat: ofAbility(1.3, 2988, [[0.02, 'typeGround']], (_t, _s, A) => {
    const q = K.env(0.05, 1.2, 0.25, 0.2);
    for (let i = 0; i < 5; i++)
      K.ln(
        Array.from({ length: 13 }, (_, k) => [
          A.x + Math.cos(Math.PI + (k / 12) * Math.PI) * (50 + i * 2),
          A.y + 20 + Math.sin(Math.PI + (k / 12) * Math.PI) * (76 - i * 6),
        ]),
        5 * q,
        i % 2 ? 'lodo' : 'arena',
        0.85,
      );
    K.rain('bola', 'arena', { w: 'A', t0: 0.15, t1: 0.8, n: 16, r: 4, h: 30, W: 130, fl: 0.3 });
  }),
  damp: ofAbility(1.4, 3001, [[0.02, 'typeWater']], () => {
    K.clouds('agua', { w: 'A', t0: 0.02, t1: 1.3, n: 9, W: 180, H: 90, r: 13 });
    K.rain('gota', 'agua', { w: 'A', t0: 0.1, t1: 0.9, n: 16, r: 5, slant: 0, h: 50 });
    K.wash('agua', 0.12, 0.1, 1.3);
  }),
} satisfies Record<string, OwnMove>;
