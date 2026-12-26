import type { OwnMove } from '../frame';
import { TAU, mix } from '../maths';
import { K, ofAbility } from '../pieces';

/** What passes from the one with the ability to the other one, by contact or as it faints */
export default {
  static: ofAbility(
    1.3,
    460,
    [
      [0.02, 'typeElectric'],
      [0.45, 'typeElectric'],
    ],
    () => {
      K.dk(0.3);
      K.crackle(0.02, 0.5, { w: 'A', n: 6, R: 50 });
      K.bolt(0.3, { from: 'A', w: 3, len: 0.3, amp: 26, ring: 0 });
      K.crackle(0.45, 1.2, { n: 5 });
    },
  ),
  'flame-body': ofAbility(
    1.4,
    721,
    [
      [0.02, 'typeFire'],
      [0.65, 'typeFire'],
    ],
    (_t, _s, _A, D) => {
      K.dk(0.3);
      K.aura('n', { t0: 0.02, t1: 0.6, size: 14 });
      K.drain('n', { from: 'A', to: 'D', n: 8, t0: 0.25, t1: 0.45, r: 9, arc: 20 });
      K.flames(D.x, D.foot, 80, 80, 20, 11, K.env(0.65, 1.3), 5);
    },
  ),
  'poison-point': ofAbility(1.3, 920, [[0.02, 'typePoison']], () => {
    K.dk(0.25);
    for (let i = 0; i < 8; i++) {
      const [x, y] = K.pos('A'),
        q = (i / 8) * TAU,
        u = K.env(0.03, 0.5, 0.12, 0.1);
      K.gl('aguja', x + Math.cos(q) * 56 * u, y + Math.sin(q) * 52 * u, 17 * u, q + 1.57, 'veneno');
    }
    K.shots('aguja', 'veneno', { w: 'A', n: 4, t0: 0.3, gap: 0.03, fl: 0.22, r: 11, arc: 0 });
    K.rise('burbuja', 'veneno', { w: 'D', t0: 0.55, t1: 1.25, n: 9, life: 0.45 });
  }),
  'poison-touch': ofAbility(
    1.3,
    1057,
    [
      [0.02, 'typePoison'],
      [0.32, 'blow'],
    ],
    () => {
      K.dk(0.25);
      K.strike('palma', 'veneno', 0.1, 0.32, { r: 22, dist: 90 });
      K.hit(0.32, 'veneno', { n: 8, R: 50, star: 26, ring: 40, push: 3 });
      K.tint('D', 'veneno', 0.55, 0.35, 1.2);
      K.rain('gota', 'veneno', { t0: 0.4, t1: 0.8, n: 7, r: 6, h: 0, W: 60, slant: 0 });
    },
  ),
  'effect-spore': ofAbility(1.5, 1194, [[0.02, 'typeGrass']], () => {
    K.dk(0.2);
    for (const [k, q] of [
      ['planta', 0],
      ['oro', 0.08],
      ['veneno', 0.16],
    ] as const)
      K.clouds(k, { from: 'A', t0: 0.05 + q, t1: 1.4, n: 5, r: 9, W: 110, H: 60 });
    K.rain('bola', 'planta', { t0: 0.4, t1: 1, n: 14, r: 4, fl: 0.5, slant: 0, h: 40, pop: 0 });
  }),
  'cute-charm': ofAbility(1.4, 1269, [[0.02, 'love']], () => {
    K.icon('brillo', 'luz', 0.03, 0.4, { w: 'A', r: 14, dx: 26, dy: -60 });
    K.shots('corazon', 'hada', {
      w: 'A',
      n: 5,
      t0: 0.12,
      gap: 0.07,
      fl: 0.45,
      r: 11,
      arc: 40,
      face: 0,
      pop: 0.4,
    });
    K.icon('corazon', 'rojo', 0.75, 1.35, { r: 18, dy: -40, mode: 'beat' });
  }),
  'cursed-body': ofAbility(
    1.5,
    1437,
    [
      [0.02, 'curse'],
      [0.75, 'locked'],
    ],
    () => {
      K.dk(0.6);
      K.aura('sombra', { t0: 0.02, t1: 0.8, n: 28 });
      K.drain('sombra', { from: 'A', to: 'D', n: 8, t0: 0.25, t1: 0.45, r: 9 });
      K.icon('candado', 'sombra', 0.75, 1.45, { r: 20, mode: 'shake' });
    },
  ),
  aftermath: ofAbility(
    1.5,
    1512,
    [
      [0, 'charge'],
      [0.4, 'explosion'],
    ],
    (_t, _s, A) => {
      K.dk(0.5);
      for (let i = 0; i < 3; i++)
        K.tint('A', i % 2 ? 'luz' : 'rojo', 0.9, i * 0.12, 0.12 + i * 0.12, 3);
      K.flash(0.4, 0.4);
      K.quake(0.4, 0.9, 8);
      K.burst(0.4, A.x, A.y, { n: 34, R: 150, size: 20, life: 0.7, p: 'n' });
      K.hit(0.52, 'oro', { n: 12, R: 90, star: 60, ring: 80 });
      K.clouds('oscuro', { w: 'A', t0: 0.6, t1: 1.45, n: 8, r: 15, W: 130 });
    },
  ),
  stench: ofAbility(1.4, 1556, [[0.02, 'typePoison']], () => {
    K.clouds('acido', { from: 'A', t0: 0.05, t1: 1.35, n: 11, r: 12, W: 120, H: 70 });
    K.lean(0.6, 1.2, 0.24, 'D');
    K.icon('aviso', 'luz', 0.7, 1.25, { r: 13, dy: -58, mode: 'shake' });
  }),
  synchronize: ofAbility(1.5, 1848, [[0.02, 'typePsychic']], (t, _s, A, D) => {
    K.dk(0.4);
    for (const w of ['A', 'D'] as const)
      K.rings('psi', { w, t0: 0.05, n: 3, gap: 0.2, R0: 70, R1: 24, len: 0.5 });
    for (let k = 0; k < 2; k++)
      K.ln(
        Array.from({ length: 25 }, (_, i) => [
          mix(A.x, D.x, i / 24),
          mix(A.y, D.y, i / 24) + Math.sin((i / 24) * 12 - t * 14 + k * Math.PI) * 14,
        ]),
        3,
        k ? 'rosa' : 'psi',
        K.env(0.1, 1.2),
      );
    K.tint('D', 'psi', 0.45, 0.8, 1.4);
  }),
  'liquid-ooze': ofAbility(
    1.4,
    1985,
    [
      [0.02, 'typePoison'],
      [0.6, 'damage'],
    ],
    () => {
      K.dk(0.3);
      K.drain('acido', { from: 'A', to: 'D', n: 10, t0: 0.05, t1: 0.4, r: 8, arc: 26 });
      K.tint('D', 'acido', 0.6, 0.55, 1.3);
      K.hit(0.6, 'acido', { n: 8, R: 50, star: 24, ring: 40, push: 4 });
      K.rise('burbuja', 'acido', { w: 'D', t0: 0.6, t1: 1.35, n: 8, life: 0.5 });
    },
  ),
} satisfies Record<string, OwnMove>;
