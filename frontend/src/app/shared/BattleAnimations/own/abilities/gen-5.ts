import type { OwnMove } from '../frame';
import { TAU, soft, span } from '../maths';
import { K, ofAbility } from '../pieces';
import { X } from '../shortcuts';
import { emblem, strikesBack } from './signs';

/** The abilities that come with the Pokémon of generation 5, none of them in the game yet */
export default {
  defeatist: ofAbility(
    1.5,
    5074,
    [
      [0.03, 'typeWater'],
      [0.45, 'statFallLow'],
    ],
    (_t, s) => {
      K.dk(0.35);
      K.lean(0.1, 1.4, 0.3);
      s.a.y += 7 * K.env(0.1, 1.4);
      K.rain('gota', 'agua', { w: 'A', t0: 0.1, t1: 0.8, n: 5, r: 5, h: 0, slant: 0 });
      X.down(2, 'oscuro', 0.45, 1.42, 'A');
    },
  ),
  illusion: ofAbility(
    1.7,
    6002,
    [
      [0.05, 'daze'],
      [1.1, 'shatter'],
    ],
    (t, s) => {
      K.dk(0.55);
      s.a.op = 1 - 0.7 * K.env(0.1, 1.1, 0.3, 0.2);
      for (let i = 0; i < 4; i++)
        s.ghost.push({
          x: Math.cos(i * 1.57 + t * 4) * 46 * K.env(0.1, 1.1),
          y: Math.sin(i * 1.57 + t * 4) * 12,
          op: 0.4 * K.env(0.1, 1.1),
          tint: [['#ff5a88', '#6f3fd0', '#ff5a88', '#221c38'][i], 0.8],
        });
      K.hit(1.1, 'rosa', { w: 'A', n: 0, star: 40, ring: 100, push: 0, sp: 18, shake: 1 });
      K.clouds('oscuro', { w: 'A', t0: 0.9, t1: 1.6, n: 7, W: 90, H: 70, r: 11 });
    },
  ),
  'iron-barbs': ofAbility(
    1.2,
    6749,
    [
      [0.03, 'typeSteel'],
      [0.12, 'holdBack'],
      [0.35, 'impact'],
    ],
    (_t, _s, A) => {
      for (let i = 0; i < 14; i++) {
        const q = (i / 14) * TAU;
        K.gl(
          'pua',
          A.x + Math.cos(q) * 56,
          A.y + Math.sin(q) * 54,
          15 * K.env(0.03, 0.95),
          q + 1.57,
          'metal',
        );
      }
      strikesBack('metal');
    },
  ),
  mummy: ofAbility(
    1.5,
    6046,
    [
      [0.05, 'typeNormal'],
      [0.3, 'curse'],
    ],
    (t, _s, A, D) => {
      K.dk(0.45);
      for (let i = 0; i < 6; i++) {
        const u = span(t, 0.15 + i * 0.07, 0.55 + i * 0.07);
        if (u > 0 && t < 1.35)
          K.ln(
            Array.from({ length: 9 }, (_, k) => [
              D.x - 44 + k * 11 * u,
              D.foot - 10 - i * 17 + Math.sin(k + i) * 3,
            ]),
            7,
            i % 2 ? 'luz' : 'arena',
            1 - span(t, 1.15, 1.35),
          );
      }
      K.ln(
        [
          [A.x, A.y],
          [D.x - 40, D.y],
        ],
        4,
        'luz',
        K.env(0.05, 0.7),
      );
    },
  ),
  'slush-rush': ofAbility(1.3, 12366, [[0.03, 'typeFlying']], (t, _s, A, _D, z) => {
    K.winds('viento', { n: 6, t0: 0.02, t1: 1.1, w: 3, y0: A.y, y1: A.foot });
    for (let i = 0; i < 8; i++) {
      const u = (t * 2 + i / 8) % 1;
      K.pf(
        A.x - z * (20 + 80 * u),
        A.foot - 4 - Math.sin(u * Math.PI) * 26,
        11 * (1 - u) * K.env(0.02, 1.2),
        1,
        'viento',
      );
    }
    K.ghosts(0.1, 1.1, 4, 15, 'hielo');
  }),
  teravolt: ofAbility(1.6, 7235, [[0.03, 'barrier']], (t, _s, A) => {
    K.dk(0.65);
    K.crackle(0.02, 1.5, { w: 'A', n: 12, R: 76 });
    for (let i = 0; i < 3; i++)
      K.ln(
        X.arc(A.x, A.y + 14, 74 - i * 10, t * 12 + i * 2, t * 12 + i * 2 + 4, 0.38),
        5 * K.env(0.02, 1.5),
        i % 2 ? 'aural' : 'elec',
      );
    K.aura('aural', { t0: 0.3, t1: 1.55, size: 13, n: 24 });
    K.quake(0.3, 0.8, 4);
  }),
  turboblaze: ofAbility(1.6, 7160, [[0.03, 'typeFire']], (t, _s, A) => {
    K.dk(0.65);
    for (let i = 0; i < 30; i++) {
      const q = (i / 30) * TAU - t * 12;
      K.F(
        A.x + Math.cos(q) * 74,
        A.y + 14 + Math.sin(q) * 28,
        14 * K.env(0.02, 1.5),
        0.2,
        'n',
        Math.sin(q) < 0 ? 1 : 0,
      );
    }
    K.aura('w', { t0: 0.3, t1: 1.55, size: 15, n: 32, h: 1.5 });
    K.quake(0.3, 0.8, 4);
  }),
  'victory-star': ofAbility(1.5, 7085, [[0.03, 'typeFire']], (_t, _s, A) => {
    K.dk(0.4);
    const down = K.lower(A.y, 124 + 17 * 1.35);
    const w = K.env(0.05, 1.4);
    for (const k of [-1, 1])
      for (let i = 0; i < 6; i++)
        K.F(A.x + k * i * 6, A.y + down - 62 - i * 9, 12 * w, i * 0.08, 'w');
    emblem('estrella', 'oro', 0.3, 1.4, { r: 17, dy: down - 124, spin: 1 });
    K.rings('oro', { t0: 0.3, n: 3, R1: 130 });
  }),
  'zen-mode': ofAbility(1.7, 6824, [[0.03, 'barrier']], (t, s, A, _D, z) => {
    K.dk(0.6);
    s.a.rot = z * TAU * soft(span(t, 0.1, 0.6));
    K.aura('b', { t0: 0.4, t1: 1.6, size: 13, n: 28 });
    K.icon('espiral', 'aural', 0.6, 1.6, { w: 'A', r: 23, dy: -84, spin: 1 });
    K.rings('aural', { w: [A.x, A.foot], t0: 0.6, n: 3, sq: 0.3 });
  }),
} satisfies Record<string, OwnMove>;
