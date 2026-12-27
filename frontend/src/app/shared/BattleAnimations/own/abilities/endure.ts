import type { OwnMove } from '../frame';
import { TAU, cl, span } from '../maths';
import { K, ofAbility } from '../pieces';

/** Those that take less damage */
export default {
  sturdy: ofAbility(1.3, 8680, [[0.02, 'holdBack']], () => {
    K.dk(0.35);
    K.hit(0.08, 'luz', { w: 'A', n: 0, star: 50, ring: 50, shake: 6 });
    K.wall('roca', 0.02, 1.2, { k: 'hexa', rows: 2, r: 17, d: 50 });
    K.cracks('roca', 0.1, 1.1, { w: 'A', L: 70 });
    K.icon('escudo', 'roca', 0.4, 1.2, { w: 'A', r: 24 });
  }),
  multiscale: ofAbility(1.3, 8941, [[0.02, 'typeDragon']], (t, _s, A) => {
    K.dk(0.35);
    for (let i = 0; i < 5; i++)
      for (let k = 0; k < 5; k++) {
        const on = cl(1 - Math.abs(span(t, 0.05, 0.8) * 10 - i - k - 1) * 0.5);
        K.gl(
          'escudo',
          A.x - 44 + k * 22 + (i % 2) * 11,
          A.y - 44 + i * 23,
          13 * K.env(0.02, 1.2),
          0,
          i % 2 ? 'aural' : 'rosa',
          0.35 + 0.65 * on,
        );
      }
  }),
  filter: ofAbility(1.3, 8954, [[0.02, 'barrier']], (_t, _s, A, _D, z) => {
    const q = K.env(0.02, 1.2),
      x = A.x + z * 60;
    for (let i = 0; i < 9; i++)
      K.ln(
        [
          [x, A.y - 60 + i * 15],
          [x + 12 * z, A.y - 60 + i * 15],
        ],
        5 * q,
        'aural',
        0.8,
      );
    K.drain('rojo', { from: 'D', to: [x + 14 * z, A.y], n: 7, t0: 0.02, t1: 0.3, r: 11, arc: 16 });
    K.drain('aural', { from: [x, A.y], to: 'A', n: 7, t0: 0.4, t1: 0.6, r: 5, arc: 10 });
  }),
  'thick-fat': ofAbility(1.3, 9184, [[0.02, 'notVeryEffective']], (t, s) => {
    const w = Math.sin(t * 16) * K.env(0.1, 1, 0.05, 0.5);
    s.a.s *= 1 + 0.06 * K.env(0.02, 1.2) + 0.05 * w;
    K.tint('A', 'arena', 0.4, 0.02, 1.2, 3);
    K.shots('bola', 'rojo', { w: 'D', to: 'A', n: 1, t0: -0.1, fl: 0.3, r: 10, spr: 0, pop: 0 });
    K.shots('bola', 'hielo', { w: 'D', to: 'A', n: 1, t0: 0, fl: 0.3, r: 10, spr: 0, pop: 0 });
    K.rings('arena', { t0: 0.2, n: 2, R1: 80 });
  }),
  'marvel-scale': ofAbility(1.4, 9414, [[0.02, 'typeFairy']], (t, _s, A) => {
    K.dk(0.35);
    for (let i = 0; i < 14; i++) {
      const q = (i / 14) * TAU + t * 2;
      K.gl(
        'escudo',
        A.x + Math.cos(q) * 58,
        A.y + Math.sin(q) * 54,
        12 * K.env(0.03 + i * 0.02, 1.3),
        q + 1.57,
        (['rosa', 'aural', 'cura', 'oro'] as const)[i % 4],
        1,
        Math.sin(q) < 0,
      );
    }
    K.lz('A', 'rosa', 120, K.env(0.03, 1.3));
  }),
  'battle-armor': ofAbility(1.3, 9551, [[0.02, 'typeSteel']], () => {
    K.hit(0.12, 'metal', { w: 'A', n: 0, star: 34, ring: 60, sp: 20, shake: 3 });
    K.tint('A', 'metal', 0.7, 0.05, 1.1, 2);
    for (const [x, y, q] of [
      [0, -58, 0],
      [-46, 6, -0.3],
      [46, 6, 0.3],
    ])
      K.icon('escudo', 'metal', 0.03, 1.15, { w: 'A', r: 18, dx: x, dy: y, q });
  }),
  'shell-armor': ofAbility(1.3, 9657, [[0.02, 'holdBack']], (_t, _s, A) => {
    const q = K.env(0.03, 1.2, 0.2, 0.15);
    for (let i = 0; i < 3; i++) {
      const n = 9 - i * 3 + (i > 1 ? 1 : 0);
      for (let k = 0; k < n; k++) {
        const w = Math.PI + ((k + 0.5) / n) * Math.PI;
        K.gl(
          'hexa',
          A.x + Math.cos(w) * (62 - i * 23),
          A.foot - 16 + Math.sin(w) * (100 - i * 32),
          15 * q,
          0.5,
          i % 2 ? 'arena' : 'lodo',
        );
      }
    }
    K.hit(0.25, 'luz', { w: [A.x + 34, A.y - 36], n: 0, star: 28, ring: 40, sp: 12, shake: 2 });
  }),
  'shield-dust': ofAbility(1.3, 9794, [[0.02, 'typeFairy']], () => {
    K.orbit('brillo', 'oro', { n: 14, R: 62, r: 6, sq: 0.8, spd: 3, t0: 0.02, t1: 1.25 });
    K.orbit('bola', 'bicho', { n: 16, R: 54, r: 3, sq: 0.8, spd: -4, t0: 0.02, t1: 1.25 });
    K.rings('oro', { t0: 0.3, n: 1, R1: 80 });
  }),
  'magic-guard': ofAbility(1.4, 9931, [[0.02, 'barrier']], (t, _s, A) => {
    K.dk(0.45);
    const q = K.env(0.03, 1.3, 0.2, 0.2);
    for (const [R, n, d] of [
      [66, 6, 1],
      [50, 3, -1.4],
    ]) {
      K.ln(
        Array.from({ length: 25 }, (_, i) => [
          A.x + Math.cos((i / 24) * TAU) * R,
          A.y + Math.sin((i / 24) * TAU) * R,
        ]),
        2.6 * q,
        'psi',
      );
      K.ln(
        Array.from({ length: n + 1 }, (_, i) => [
          A.x + Math.cos((i / n) * TAU + t * d) * R,
          A.y + Math.sin((i / n) * TAU + t * d) * R,
        ]),
        2.4 * q,
        'rosa',
      );
    }
    K.orbit('brillo', 'rosa', { n: 5, R: 70, r: 8, sq: 0.9, t0: 0.1, t1: 1.3 });
  }),
  'rock-head': ofAbility(1.2, 10006, [[0.02, 'typeRock']], () => {
    const [x, y] = K.pos('A');
    K.icon('piedra', 'roca', 0.03, 1.1, { w: 'A', r: 24, dy: -62 });
    K.hit(0.2, 'roca', {
      w: [x, y + K.lower(y, 62 + 24 * 1.35) - 62],
      n: 0,
      star: 34,
      ring: 50,
      sp: 14,
      shake: 3,
    });
    K.lean(0.1, 0.4, 0.3);
  }),
} satisfies Record<string, OwnMove>;
