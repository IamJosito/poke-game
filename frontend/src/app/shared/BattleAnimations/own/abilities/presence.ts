import type { OwnMove } from '../frame';
import { TAU, mix, soft, span } from '../maths';
import { K, ofAbility } from '../pieces';

/** Those that tell something, copy or hold the other one */
export default {
  anticipation: ofAbility(1.4, 13113, [[0.02, 'locked']], () => {
    K.sway(0.1, 0.6, 3, 60);
    K.icon('aviso', 'oro', 0.08, 1.3, { w: 'A', r: 22, dy: -86, mode: 'shake' });
    K.rings('oro', { t0: 0.08, n: 2, gap: 0.25 });
    K.rain('gota', 'agua', { w: 'A', t0: 0.3, t1: 0.7, n: 4, r: 5, h: 0, slant: 0 });
  }),
  forewarn: ofAbility(1.5, 13126, [[0.02, 'typePsychic']], () => {
    K.dk(0.55);
    K.icon('ojo', 'psi', 0.05, 1.4, { w: 'A', r: 20, dy: -84 });
    K.waves('psi', { w: 'D', to: 'A', t0: 0.15, n: 4, gap: 0.14 });
    K.icon('carta', 'oro', 0.5, 1.4, { r: 20, dy: -30, mode: 'float' });
    K.icon('aviso', 'rojo', 0.6, 1.4, { r: 9, dy: -30, mode: 'float' });
  }),
  trace: ofAbility(1.5, 13170, [[0.02, 'typePsychic']], (t, _s, A, D) => {
    K.dk(0.4);
    const u = soft(span(t, 0.2, 0.8));
    for (const [w, q] of [
      ['D', K.env(0.02, 0.6)],
      ['A', K.env(0.75, 1.42)],
    ] as const) {
      const [x, y] = K.pos(w);
      K.ln(
        [
          [x - 44, y - 48],
          [x + 44, y - 48],
          [x + 44, y + 48],
          [x - 44, y + 48],
          [x - 44, y - 48],
        ],
        3 * q,
        'aural',
      );
    }
    K.gl(
      'espiral',
      mix(D.x, A.x, u),
      mix(D.y, A.y, u) - Math.sin(u * Math.PI) * 50,
      15 * K.env(0.12, 0.95),
      t * 7,
      'aural',
    );
    K.tint('A', 'aural', 0.4, 0.8, 1.42);
  }),
  imposter: ofAbility(
    1.7,
    13400,
    [
      [0.02, 'daze'],
      [1.2, 'typeFairy'],
    ],
    (t, s, A) => {
      K.dk(0.4);
      const q = K.env(0.05, 1.3, 0.3, 0.2);
      s.a.op = 1 - 0.85 * q;
      for (let i = 0; i < 18; i++) {
        const w = (i / 18) * TAU;
        K.F(
          A.x + Math.cos(w) * 40 * (1 + 0.2 * Math.sin(w * 3 + t * 9)),
          A.y + 8 + Math.sin(w) * 40,
          22 * q,
          0.1,
          'rosa',
          i % 2,
        );
      }
      K.F(A.x, A.y + 8, 46 * q, 0.1, 'rosa');
      K.icon('mascara', 'rosa', 0.1, 0.7, { w: 'A', r: 20, dy: -84 });
      K.flash(1.2, 0.5);
      K.hit(1.2, 'rosa', { w: 'A', n: 0, star: 40, ring: 100, sp: 20, shake: 2 });
    },
  ),
  'mold-breaker': ofAbility(
    1.4,
    13661,
    [
      [0.4, 'heavyBlow'],
      [0.4, 'shatter'],
    ],
    (t, _s, A) => {
      K.dk(0.45);
      K.icon('hexa', 'roca', 0.02, 0.4, { w: 'A', r: 40 });
      K.hit(0.4, 'oro', { w: 'A', n: 0, star: 54, ring: 110, sp: 22, shake: 7 });
      for (let i = 0; i < 8; i++) {
        const u = span(t, 0.4, 1.1),
          q = (i / 8) * TAU;
        if (u > 0 && u < 1)
          K.gl(
            'piedra',
            A.x + Math.cos(q) * 120 * u,
            A.y + Math.sin(q) * 90 * u + 60 * u * u,
            13 * (1 - u * 0.6),
            u * 6,
            'roca',
          );
      }
      K.aura('oro', { t0: 0.4, t1: 1.35, n: 24 });
    },
  ),
  'neutralizing-gas': ofAbility(1.9, 13922, [[0.02, 'typePoison']], (_t, s) => {
    K.dk(0.35);
    K.clouds('veneno', {
      w: 'C',
      from: 'A',
      t0: 0.02,
      t1: 1.8,
      n: 26,
      W: s.w + 28,
      H: (150 * s.h) / 238,
      r: 27,
    });
    K.wash('veneno', 0.16, 0.2, 1.8);
    K.icon('calavera', 'veneno', 0.4, 1.2, { w: 'A', r: 15, dy: -86 });
  }),
  pressure: ofAbility(1.5, 13811, [[0.02, 'curse']], (t, s, _A, D) => {
    K.dk(0.75);
    K.wash('sombra', 0.16, 0.05, 1.4);
    for (let i = 0; i < 5; i++) {
      const u = (t * 1.6 + i / 5) % 1;
      K.ln(
        [
          [D.x - 60, D.y - 110 + u * 90],
          [D.x + 60, D.y - 110 + u * 90],
        ],
        4 * (1 - u),
        'sombra',
        K.env(0.1, 1.35),
      );
    }
    s.d.s *= 1 - 0.07 * K.env(0.2, 1.3);
    K.quake(0.1, 0.8, 3);
    K.aura('sombra', { t0: 0.03, t1: 1.4, n: 28, size: 14 });
  }),
  unaware: ofAbility(1.4, 13917, [[0.02, 'daze']], () => {
    K.icon('duda', 'luz', 0.05, 1.3, { w: 'A', r: 19, dy: -84 });
    K.lean(0.1, 1.1, 0.14);
    K.icon('flecha', 'cura', 0.1, 0.6, { r: 13, dx: -14, dy: -20 });
    K.icon('flecha', 'cura', 0.15, 0.65, { r: 13, dx: 14, dy: -20 });
    K.clouds('luz', { t0: 0.5, t1: 1.3, n: 4, W: 60, H: 30, r: 9 });
  }),
  'serene-grace': ofAbility(1.4, 14209, [[0.02, 'typeFairy']], (_t, _s, A) => {
    const top = A.y + K.lower(A.y, 78 + 8 + 2);
    K.ln(
      Array.from({ length: 25 }, (_, i) => [
        A.x + Math.cos((i / 24) * TAU) * 30,
        top - 78 + Math.sin((i / 24) * TAU) * 8,
      ]),
      4,
      'oro',
      K.env(0.03, 1.3),
    );
    for (const k of [-1, 1])
      K.gl('ala', A.x + k * 56, A.y - 10, 26 * K.env(0.1, 1.3), k * 0.2, 'luz', 0.9, 1, k);
    K.rise('brillo', 'oro', { n: 12, t0: 0.1, t1: 1.35, r: 7, life: 0.55 });
  }),
  'arena-trap': ofAbility(1.6, 14284, [[0.02, 'typeGround']], (t, s, _A, D) => {
    K.dk(0.2);
    const q = K.env(0.05, 1.5, 0.3, 0.25);
    for (let i = 0; i < 4; i++)
      K.ln(
        Array.from({ length: 25 }, (_, k) => [
          D.x + Math.cos((k / 24) * TAU + t * 4) * (90 - i * 19),
          D.foot - 4 + Math.sin((k / 24) * TAU + t * 4) * (24 - i * 5) + i * 4,
        ]),
        6 * q,
        i % 2 ? 'lodo' : 'arena',
        1,
        i < 2,
      );
    s.d.y += 14 * q;
    for (const k of [-1, 1])
      K.gl('cuerno', D.x + k * 62, D.foot - 14, 20 * q, k > 0 ? Math.PI + 0.5 : -0.5, 'lodo');
  }),
  'magnet-pull': ofAbility(1.5, 14452, [[0.02, 'typeElectric']], (t, _s, A, D) => {
    K.dk(0.35);
    for (const k of [-1, 1])
      for (let j2 = 1; j2 < 4; j2++)
        K.ln(
          Array.from({ length: 17 }, (_, i) => {
            const w = i / 16;
            return [mix(A.x, D.x, w), mix(A.y, D.y, w) + k * Math.sin(w * Math.PI) * j2 * 22];
          }),
          2.4,
          k < 0 ? 'rojo' : 'aural',
          K.env(0.05, 1.4) * (0.5 + 0.5 * Math.sin(t * 14 - j2)),
        );
    K.drain('metal', { k: 'gema', n: 8, t0: 0.1, t1: 0.6, r: 7, arc: 20 });
    K.sway(0.4, 1.2, 3, 40, 'D');
  }),
  infiltrator: ofAbility(1.5, 14589, [[0.02, 'typeGhost']], (t, s, A, D, z) => {
    K.dk(0.55);
    K.wall('psi', -0.4, 1.4, { w: 'D', k: 'carta', rows: 2, r: 17, d: 56 });
    s.ghost.push({
      x: (D.x - z * 40 - A.x) * soft(span(t, 0.15, 0.7)),
      y: (D.foot - A.foot) * soft(span(t, 0.15, 0.7)),
      s: mix(1, D.h / A.h, soft(span(t, 0.15, 0.7))),
      op: 0.75 * K.env(0.1, 1.1),
      tint: ['#2c1748', 0.85],
    });
    s.a.op = 1 - 0.4 * K.env(0.1, 1.2);
    K.rings('sombra', { w: 'D', t0: 0.6, n: 2 });
  }),
} satisfies Record<string, OwnMove>;
