import type { OwnMove } from '../frame';
import { TAU, mix, soft, span } from '../maths';
import { K, ofAbility } from '../pieces';
import { rises } from './signs';

/** Those that change a stat: with its arrows, which take the place of the effect of the stat */
export default {
  intimidate: ofAbility(
    1.6,
    3324,
    [
      [0.02, 'typeDark'],
      [0.7, 'statFall'],
    ],
    (_t, _s, A) => {
      K.dk(0.65);
      const top = A.y + K.lower(A.y, 84 + 16);
      K.size('A', 1.12, 0.05, 0.9);
      K.gl('ojo', A.x - 20, top - 84, 16 * K.env(0.08, 1), 0.3, 'rojo');
      K.gl('ojo', A.x + 20, top - 84, 16 * K.env(0.08, 1), -0.3, 'rojo');
      K.waves('rojo', { t0: 0.25, n: 3, gap: 0.1, r1: 60 });
      K.sway(0.55, 1.1, 3, 60, 'D');
      K.size('D', 0.92, 0.55, 1.3);
      for (let i = 0; i < 4; i++)
        K.icon('flecha', 'aural', 0.7 + i * 0.06, 1.5, {
          q: Math.PI,
          dx: (i - 1.5) * 24,
          dy: (i % 2) * 24 - 10,
          r: 12,
        });
    },
  ),
  download: ofAbility(
    1.5,
    3399,
    [
      [0.02, 'typeElectric'],
      [0.8, 'statRise'],
    ],
    (t, _s, A, D) => {
      K.dk(0.4);
      const y = D.y - 50 + 100 * span(t, 0.05, 0.5);
      K.ln(
        [
          [D.x - 60, y],
          [D.x + 60, y],
        ],
        4,
        'cura',
        K.env(0.03, 0.55),
      );
      for (let i = 0; i < 14; i++) {
        const u = soft(span(t, 0.3 + i * 0.02, 0.8 + i * 0.02));
        if (u > 0 && u < 1)
          K.gl(
            'carta',
            mix(D.x, A.x, u),
            mix(D.y, A.y, u) + Math.sin(u * 9 + i) * 16,
            6,
            0,
            'cura',
          );
      }
      rises(1, 'cura', 0.8, 1.42);
    },
  ),
  justified: ofAbility(
    1.4,
    3567,
    [
      [0.02, 'barrier'],
      [0.65, 'statRise'],
    ],
    () => {
      K.dk(0.45);
      K.icon('escudo', 'oro', 0.03, 0.7, { w: 'A', r: 30 });
      K.rings('oro', { t0: 0.3, n: 2 });
      rises(1, 'rojo', 0.65, 1.32);
      K.aura('oro', { t0: 0.35, t1: 1.3, n: 22 });
    },
  ),
  rattled: ofAbility(
    1.3,
    3642,
    [
      [0.02, 'daze'],
      [0.7, 'statRise'],
    ],
    (_t, _s, A) => {
      K.sway(0.02, 0.7, 4, 70);
      K.rain('gota', 'agua', { w: 'A', t0: 0, t1: 0.4, n: 6, r: 5, h: 0, slant: 0 });
      K.icon('aviso', 'aural', 0.05, 0.6, { w: 'A', r: 14, dy: -82, mode: 'shake' });
      K.winds('aural', {
        n: 4,
        t0: 0.5,
        t1: 1.1,
        w: 2,
        amp: 0,
        len: 0.22,
        y0: A.y - 30,
        y1: A.foot,
      });
      rises(1, 'aural', 0.7, 1.25);
    },
  ),
  'anger-point': ofAbility(
    1.6,
    3903,
    [
      [0.02, 'blow'],
      [0.7, 'statRiseHigh'],
    ],
    () => {
      K.dk(0.5);
      K.hit(0.05, 'oro', { w: 'A', n: 0, star: 40, ring: 40, shake: 4 });
      K.tint('A', 'rojo', 0.6, 0.15, 1.5);
      K.icon('cruz', 'rojo', 0.2, 0.8, { w: 'A', r: 15, dx: 24, dy: -70, mode: 'beat' });
      K.clouds('luz', {
        w: [K.pos('A')[0], K.pos('A')[1] - 50],
        t0: 0.3,
        t1: 1,
        n: 5,
        W: 110,
        H: 20,
        r: 10,
      });
      K.aura('rojo', { t0: 0.4, t1: 1.5, size: 17, n: 38, h: 1.5 });
      rises(3, 'rojo', 0.7, 1.52);
    },
  ),
  'weak-armor': ofAbility(
    1.4,
    4009,
    [
      [0.02, 'shatter'],
      [0.6, 'statFall'],
    ],
    (t, _s, A) => {
      K.hit(0.15, 'metal', { w: 'A', n: 0, star: 40, ring: 60, sp: 14, shake: 4 });
      for (let i = 0; i < 9; i++) {
        const u = span(t, 0.15, 0.9),
          q = (i / 9) * TAU;
        if (u > 0 && u < 1)
          K.gl(
            'hexa',
            A.x + Math.cos(q) * (40 + 90 * u),
            A.y + Math.sin(q) * (40 + 60 * u) + 60 * u * u,
            12 * (1 - u),
            u * 6,
            'metal',
          );
      }
      K.icon('flecha', 'aural', 0.55, 1.3, { w: 'A', q: Math.PI, dx: -18, dy: -82, r: 12 });
      K.icon('flecha', 'cura', 0.6, 1.32, { w: 'A', dx: 14, dy: -86, r: 12 });
      K.icon('flecha', 'cura', 0.66, 1.34, { w: 'A', dx: 36, dy: -86, r: 12 });
    },
  ),
  steadfast: ofAbility(
    1.3,
    4115,
    [
      [0.02, 'holdBack'],
      [0.6, 'statRise'],
    ],
    (_t, _s, A) => {
      K.icon('ojo', 'aural', 0.03, 0.6, { w: 'A', r: 14, dy: -80 });
      K.ln(
        [
          [A.x - 70, A.foot - 4],
          [A.x + 70, A.foot - 4],
        ],
        4,
        'aural',
        K.env(0.05, 1.1),
      );
      K.rings('aural', { w: [A.x, A.foot - 4], t0: 0.1, n: 2, sq: 0.28, R1: 110 });
      rises(1, 'aural', 0.6, 1.25);
    },
  ),
  moxie: ofAbility(
    1.4,
    4128,
    [
      [0.02, 'jump'],
      [0.65, 'statRise'],
    ],
    () => {
      K.dk(0.3);
      K.hop(0.05, 0.35, 18);
      K.icon('estrella', 'oro', 0.1, 0.8, { w: 'A', r: 20, dy: -84, spin: 2 });
      K.shots('estrella', 'oro', {
        w: 'A',
        to: [K.pos('A')[0], K.pos('A')[1] - 40],
        n: 7,
        t0: 0.12,
        gap: 0.02,
        fl: 0.5,
        spr: 170,
        r: 7,
        pop: 0,
        spin: 6,
      });
      rises(1, 'rojo', 0.7, 1.32);
    },
  ),
  competitive: ofAbility(
    1.4,
    4451,
    [
      [0.02, 'typeFairy'],
      [0.45, 'statRiseHigh'],
    ],
    () => {
      K.dk(0.35);
      const [x, y] = K.pos('A');
      K.icon('flecha', 'aural', 0.02, 0.32, { w: 'A', q: Math.PI, r: 13, dy: -80 });
      K.hit(0.32, 'rosa', {
        w: [x, y + K.lower(y, 80 + 13 * 1.35) - 80],
        n: 0,
        star: 30,
        ring: 50,
        sp: 10,
        shake: 1,
      });
      K.aura('rosa', { t0: 0.35, t1: 1.3, n: 24 });
      rises(2, 'rosa', 0.45, 1.32);
    },
  ),
  defiant: ofAbility(
    1.4,
    4464,
    [
      [0.02, 'holdBack'],
      [0.45, 'statRiseHigh'],
    ],
    () => {
      K.dk(0.35);
      const [x, y] = K.pos('A');
      K.icon('flecha', 'aural', 0.02, 0.32, { w: 'A', q: Math.PI, r: 13, dy: -80 });
      K.icon('puno', 'rojo', 0.16, 0.5, { w: 'A', r: 17, dy: -50, q: -1.57 });
      K.hit(0.32, 'rojo', {
        w: [x, y + K.lower(y, 80 + 13 * 1.35) - 80],
        n: 0,
        star: 34,
        ring: 50,
        sp: 12,
        shake: 3,
      });
      rises(2, 'rojo', 0.45, 1.32);
      K.hop(0.3, 0.55, 12);
    },
  ),
} satisfies Record<string, OwnMove>;
