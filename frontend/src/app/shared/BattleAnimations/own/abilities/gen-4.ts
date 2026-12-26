import type { OwnMove } from '../frame';
import { TAU, out, span } from '../maths';
import { K, ofAbility } from '../pieces';
import { SCENERIES } from '../scenery';
import { X } from '../shortcuts';
import { emblem, rises } from './signs';

/** The abilities that come with the Pokémon of generation 4, none of them in the game yet */
export default {
  'bad-dreams': ofAbility(
    1.6,
    4694,
    [
      [0.05, 'curse'],
      [0.7, 'damage'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.75);
      const top = D.y + K.lower(D.y, 66 + 10 + 21);
      for (let i = 0; i < 3; i++)
        K.gl(
          'nube',
          D.x + (i - 1) * 40,
          top - 66 - (i % 2) * 10,
          21 * K.env(0.1, 1.45),
          0,
          'oscuro',
          1,
          1,
        );
      for (const k of [-1, 1])
        K.gl('ojo', D.x + k * 18, top - 70, 12 * K.env(0.3, 1.4), k * 0.3, 'rojo');
      K.sway(0.5, 1.3, 3, 60, 'D');
      K.blink(0.7, 1.2, 3);
    },
  ),
  'flare-boost': ofAbility(1.5, 5684, [[0.03, 'typeFire']], () => {
    K.dk(0.5);
    K.aura('n', { t0: 0.02, t1: 1.45, size: 17, n: 38, h: 1.6 });
    K.icon('estrella', 'rosa', 0.2, 1.4, { w: 'A', r: 19, dy: -90, spin: 2 });
    K.size('A', 1.08, 0.2, 1.4);
  }),
  'flower-gift': ofAbility(
    1.5,
    4588,
    [
      [0.03, 'typeFairy'],
      [0.8, 'statRise'],
    ],
    (t, _s, A) => {
      K.wash('oro', 0.12, 0.1, 1.4);
      const top = A.y + K.lower(A.y, 62 + 26 + 24);
      for (let i = 0; i < 5; i++)
        K.gl(
          'petalo',
          A.x + Math.cos(i * 1.257 - 1.57) * 26,
          top - 62 + Math.sin(i * 1.257 - 1.57) * 26,
          24 * out(span(t, 0.1 + i * 0.05, 0.4 + i * 0.05)) * (1 - span(t, 1.25, 1.42)),
          i * 1.257,
          'hada',
        );
      K.rain('petalo', 'hada', {
        w: 'all',
        t0: 0.3,
        t1: 1.1,
        n: 20,
        r: 7,
        spin: 3,
        pop: 0,
        slant: 20,
      });
      rises(1, 'rojo', 0.8, 1.42);
    },
  ),
  heatproof: ofAbility(1.3, 2745, [[0.03, 'typeSteel']], (t, _s, A, _D, z) => {
    K.dk(0.25);
    for (let i = 0; i < 14; i++) {
      const u = span(t, 0.05 + i * 0.01, 0.4 + i * 0.01),
        q = (i - 6.5) * 0.16;
      if (u > 0 && u < 1)
        K.F(A.x + z * (150 * (1 - u) + 50), A.y + q * 60, 13 * (1 - span(u, 0.7, 1)), u * 0.5);
    }
    K.ln(
      X.arc(A.x + z * 10, A.y, 62, z > 0 ? -1.2 : Math.PI - 1.2, z > 0 ? 1.2 : Math.PI + 1.2),
      7 * K.env(0.1, 1.2),
      'metal',
    );
    K.tint('A', 'metal', 0.4, 0.3, 1.2, 3);
  }),
  klutz: ofAbility(
    1.4,
    3306,
    [
      [0.1, 'moveFailed'],
      [0.76, 'impact'],
    ],
    (t, s, A, _D, z) => {
      const u = span(t, 0.15, 0.75);
      K.gl(
        'bayas',
        A.x + z * 30 * u,
        A.y +
          K.lower(A.y, 60 + 24 + 14) * (1 - u) -
          60 -
          Math.abs(Math.sin(u * 9)) * 24 * (1 - u) +
          110 * u * u,
        14 * (1 - span(t, 1.1, 1.3)),
        u * 8,
        'rojo',
      );
      s.a.rot = Math.sin(t * 13) * 0.16 * K.env(0.1, 0.9);
      K.sparks(0.76, A.x + z * 30, A.foot - 6, { n: 8, R: 34, c: 'luz' });
      emblem('duda', 'luz', 0.8, 1.35, { r: 13 });
    },
  ),
  'motor-drive': ofAbility(
    1.4,
    2670,
    [
      [0.03, 'typeElectric'],
      [0.7, 'statRise'],
    ],
    () => {
      K.dk(0.45);
      K.crackle(0.02, 0.6, { w: 'A', n: 7, R: 62 });
      K.gather('elec', 0.02, 0.6, { R: 90 });
      K.ghosts(0.6, 1.3, 4, 15, 'elec');
      rises(1, 'aural', 0.7, 1.32);
    },
  ),
  multitype: ofAbility(
    1.7,
    4389,
    [
      [0.03, 'typeFighting'],
      [0.85, 'holdBack'],
    ],
    (t, _s, A) => {
      K.dk(0.5);
      (
        ['rojo', 'agua', 'planta', 'elec', 'hielo', 'psi', 'dragon', 'oscuro', 'hada'] as const
      ).forEach((q, i) => {
        const Q = (i / 9) * TAU + t * 1.6;
        K.gl(
          'carta',
          A.x + Math.cos(Q) * 76,
          A.y + Math.sin(Q) * 56,
          14 * K.env(0.04 + i * 0.02, 1.5),
          Q + 1.57,
          q,
          1,
          Math.sin(Q) < 0,
        );
      });
      K.hit(0.85, 'luz', { w: 'A', n: 0, star: 46, ring: 110, push: 0, sp: 20, shake: 1 });
    },
  ),
  sharpness: ofAbility(
    1.3,
    24528,
    [
      [0.03, 'typeNormal'],
      [0.6, 'cut'],
    ],
    (t, _s, A, _D, z) => {
      K.dk(0.45);
      K.gl('espada', A.x + z * 34, A.y - 20, 36 * K.env(0.03, 1.2), z * 0.5, 'metal');
      K.gl(
        'brillo',
        A.x + z * 34 + z * 28 * span(t, 0.25, 0.6) - z * 8,
        A.y + 6 - 56 * span(t, 0.25, 0.6),
        17 * K.env(0.22, 0.75),
        t * 3,
        'luz',
      );
      K.cuts('luz', { t0: 0.6, n: 3, gap: 0.05, q: 0.4, dq: 1.9, L: 62, w: 7 });
    },
  ),
  'slow-start': ofAbility(1.5, 3735, [[0.03, 'typeSteel']], (t, s, A) => {
    K.dk(0.35);
    s.a.s *= 1 + 0.02 * Math.sin(t * 4);
    const top = A.y + K.lower(A.y, 86 + 7);
    for (let i = 0; i < 5; i++)
      K.gl(
        'bola',
        A.x - 40 + i * 20,
        top - 86,
        7 * K.env(0.05 + i * 0.06, 1.4),
        0,
        i ? 'oscuro' : 'oro',
      );
    K.tint('A', 'oscuro', 0.4, 0.05, 1.4);
    for (let i = 0; i < 3; i++)
      K.gl('eslabon', A.x + (i - 1) * 30, A.foot - 6, 11 * K.env(0.1, 1.4), 0, 'metal');
  }),
  'snow-warning': ofAbility(2, 4208, [[0.03, 'typeFlying']], (t) => {
    K.sky(SCENERIES.snow, out(span(t, 0.3, 1.9)));
    K.aura('hielo', { t0: 0.02, t1: 0.9, n: 24 });
    K.rings('hielo', { t0: 0.1, n: 2, R1: 170 });
  }),
} satisfies Record<string, OwnMove>;
