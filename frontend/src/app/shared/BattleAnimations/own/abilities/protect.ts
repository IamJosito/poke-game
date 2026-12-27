import type { OwnMove } from '../frame';
import { TAU, span } from '../maths';
import { K, ofAbility } from '../pieces';
import { REJECTED, rejects } from './signs';

/** What an ability does not let happen to its stats or its status */
export default {
  'clear-body': ofAbility(1.3, 10174, [[0.02, 'statusHealed']], (t, _s, A) => {
    K.tint('A', 'hielo', 0.6, 0.03, 1.1, 4);
    const w = span(t, 0.15, 0.7);
    if (w > 0 && w < 1)
      K.ln(
        [
          [A.x - 70 + 140 * w, A.foot - 6],
          [A.x - 40 + 140 * w, A.y - 70],
        ],
        9,
        'luz',
        0.8,
      );
    rejects('flecha', 'aural', 0.2);
  }),
  'hyper-cutter': ofAbility(
    1.3,
    10373,
    [
      [0.02, 'cut'],
      [0.35, 'locked'],
    ],
    () => {
      for (const k of [-1, 1])
        K.icon('cuerno', 'rojo', 0.03, 0.9, {
          w: 'A',
          r: 22,
          dx: k * 40,
          dy: -30,
          q: k > 0 ? Math.PI + 0.5 : -0.5,
        });
      K.cuts('luz', { t0: 0.3, n: 2, gap: 0, q: 0.8, dq: 1.55, L: 40, w: 8, c: 0, at: 'A' });
      rejects('puno', 'rojo', 0.3);
    },
  ),
  'big-pecks': ofAbility(1.3, 10417, [[0.02, 'typeFlying']], () => {
    K.size('A', 1.14, 0.08, 1.1);
    K.lean(0.05, 0.9, -0.16);
    K.rain('pluma', 'luz', {
      w: 'A',
      t0: 0.1,
      t1: 0.7,
      n: 7,
      r: 8,
      fl: 0.7,
      slant: 0,
      spin: 2,
      pop: 0,
      h: 10,
    });
    K.icon('escudo', 'aural', 0.3, 1.2, { w: 'A', r: 16, dy: -84 });
  }),
  'keen-eye': ofAbility(1.3, 10523, [[0.02, 'statusHealed']], (_t, _s, A) => {
    K.dk(0.45);
    const down = K.lower(A.y, 80 + 24 * 1.35);
    K.icon('ojo', 'oro', 0.03, 1.2, { w: 'A', r: 24, dy: -80 });
    K.ln(
      [
        [A.x - 90, A.y + down - 80],
        [A.x + 90, A.y + down - 80],
      ],
      2,
      'oro',
      K.env(0.2, 0.7),
    );
    K.icon('brillo', 'luz', 0.35, 0.8, { w: 'A', r: 12, dx: 16, dy: down - 90 });
  }),
  illuminate: ofAbility(1.4, 10722, [[0.02, 'typeFairy']], (t, _s, A) => {
    const q = K.env(0.03, 1.3, 0.3, 0.3);
    K.light(A.x, A.y, 220, '255,240,180', q);
    for (let i = 0; i < 10; i++) {
      const w = (i / 10) * TAU + t;
      K.ln(
        [
          [A.x + Math.cos(w) * 66, A.y + Math.sin(w) * 60],
          [A.x + Math.cos(w) * 100, A.y + Math.sin(w) * 90],
        ],
        4 * q,
        'oro',
      );
    }
    K.tint('A', 'oro', 0.4, 0.03, 1.3, 3);
  }),
  'inner-focus': ofAbility(1.3, 10890, [[0.02, 'typePsychic']], (_t, _s, A) => {
    K.dk(0.45);
    K.rings('psi', { t0: 0.03, n: 3, R0: 100, R1: 20, gap: 0.15 });
    K.icon('hexa', 'psi', 0.2, 1.2, { w: 'A', r: 14, dy: -80, spin: 1 });
    K.ln(
      [
        [A.x, A.foot],
        [A.x, A.y + K.lower(A.y, 80 + 14 * 1.35) - 66],
      ],
      3,
      'rosa',
      K.env(0.3, 1.1),
    );
  }),
  'own-tempo': ofAbility(1.4, 10965, [[0.02, 'statusHealed']], (t, _s, A) => {
    const q = Math.sin(t * 9) * 0.6,
      top = A.y + K.lower(A.y, 60 + 36 + 2);
    K.ln(
      [
        [A.x, top - 60],
        [A.x + Math.sin(q) * 36, top - 60 - Math.cos(q) * 36],
      ],
      3.4,
      'oro',
      K.env(0.03, 1.3),
    );
    K.gl(
      'bola',
      A.x + Math.sin(q) * 26,
      top - 60 - Math.cos(q) * 26,
      6 * K.env(0.03, 1.3),
      0,
      'rojo',
    );
    K.shots('nota', 'oro', {
      w: 'A',
      to: [A.x, A.y - 90],
      n: 3,
      t0: 0.2,
      gap: 0.22,
      fl: 0.45,
      spr: 90,
      r: 9,
      face: 0,
      pop: 0,
    });
  }),
  oblivious: ofAbility(1.4, 11102, [[0.02, 'daze']], (_t, _s, A) => {
    const top = A.y + K.lower(A.y, 74 + 14 + 8);
    for (let i = 0; i < 3; i++)
      K.gl(
        'bola',
        A.x + 24 + i * 14,
        top - 74 - i * 7,
        4 + i * 2,
        0,
        'luz',
        K.env(0.05 + i * 0.15, 1.3),
      );
    K.lean(0.1, 1.2, -0.12);
    K.shots('corazon', 'hada', {
      w: 'D',
      to: [A.x, top - 60],
      n: 2,
      t0: 0.1,
      gap: 0.2,
      fl: 0.4,
      r: 9,
      face: 0,
      pop: 0,
    });
    rejects('corazon', 'hada', 0.5);
  }),
  scrappy: ofAbility(
    1.3,
    11177,
    [
      [0.02, 'typeFighting'],
      [0.45, 'blow'],
    ],
    () => {
      K.dk(0.35);
      K.icon('puno', 'oro', 0.03, 0.5, { w: 'A', r: 18, dy: -70 });
      K.tint('D', 'sombra', 0.5, 0, 0.5);
      K.hit(0.45, 'oro', { n: 0, star: 44, ring: 70, sp: 16, push: 4 });
      K.rings('sombra', { w: 'D', t0: 0.45, n: 1, R1: 100 });
    },
  ),
  immunity: ofAbility(1.3, 11345, [[0.02, 'statusHealed']], () => {
    K.orbit('mas', 'cura', { n: 6, R: 60, r: 9, t0: 0.02, t1: 1.2, sq: 0.8 });
    rejects('calavera', 'veneno', 0.25);
  }),
  insomnia: ofAbility(1.3, 11482, [[0.02, 'statusHealed']], (_t, _s, A) => {
    const down = K.lower(A.y, REJECTED);
    for (const k of [-1, 1])
      K.icon('ojo', 'aural', 0.03, 1.2, {
        w: 'A',
        r: 13,
        dx: k * 17,
        dy: down - 56,
        mode: 'shake',
      });
    rejects('zeta', 'aural', 0.3);
  }),
  'vital-spirit': ofAbility(1.3, 11743, [[0.02, 'typeFighting']], () => {
    K.hop(0.05, 0.3, 16);
    K.hop(0.35, 0.6, 16);
    K.aura('lucha', { t0: 0.03, t1: 1.2, n: 26, size: 13 });
    rejects('zeta', 'oro', 0.35);
  }),
  limber: ofAbility(1.3, 11694, [[0.02, 'statusHealed']], (t, s, A) => {
    s.a.rot = Math.sin(t * 10) * 0.3 * K.env(0.03, 0.9);
    for (const k of [-1, 1])
      K.ln(
        Array.from({ length: 9 }, (_, i) => [
          A.x + k * (50 + Math.sin((i / 8) * Math.PI) * 16),
          A.y - 40 + i * 10,
        ]),
        3.4,
        'cura',
        K.env(0.05, 1),
      );
    rejects('rayo', 'elec', 0.35);
  }),
  'water-veil': ofAbility(1.3, 11955, [[0.02, 'typeWater']], (t, _s, A) => {
    const q = K.env(0.03, 1.2);
    for (let i = 0; i < 26; i++) {
      const w = (i / 26) * TAU;
      K.F(
        A.x + Math.cos(w) * (60 + Math.sin(w * 4 + t * 9) * 5),
        A.y + 6 + Math.sin(w) * 60,
        8 * q,
        0.1,
        'agua',
        i % 2,
      );
    }
    rejects('gota', 'lucha', 0.35);
  }),
  'leaf-guard': ofAbility(1.3, 12092, [[0.02, 'typeGrass']], () => {
    K.orbit('hoja', 'planta', { n: 9, R: 58, r: 14, sq: 0.7, spd: 3, t0: 0.02, t1: 1.25, q: 1.2 });
    K.lz('A', 'oro', 110, 0.7);
    K.rings('cura', { t0: 0.4, n: 1 });
  }),
} satisfies Record<string, OwnMove>;
