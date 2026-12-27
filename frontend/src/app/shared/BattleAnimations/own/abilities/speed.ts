import type { OwnMove } from '../frame';
import { TAU, inn, mix, out, rnd, span } from '../maths';
import { K, ofAbility } from '../pieces';

/** Speed, accuracy and evasion */
export default {
  chlorophyll: ofAbility(
    1.3,
    7191,
    [
      [0.02, 'typeGrass'],
      [0.2, 'statRise'],
    ],
    (_t, _s, A) => {
      const top = A.y + K.lower(A.y, 78 + 16);
      for (const k of [-1, 1])
        K.gl('hoja', A.x + k * 20, top - 78, 16 * K.env(0.03, 1.2), k * 0.6, 'planta');
      K.lz('A', 'oro', 110, K.env(0.03, 1.2));
      K.winds('planta', {
        n: 5,
        t0: 0.2,
        t1: 1.1,
        w: 2.4,
        amp: 4,
        len: 0.25,
        y0: A.y - 40,
        y1: A.foot,
      });
      K.ghosts(0.3, 1, 3, 15, 'planta');
    },
  ),
  'swift-swim': ofAbility(
    1.3,
    7297,
    [
      [0.02, 'typeWater'],
      [0.1, 'statRise'],
    ],
    (t, s, A) => {
      for (let i = 0; i < 3; i++)
        K.ln(
          Array.from({ length: 15 }, (_, k) => [
            A.x - 90 + k * 13,
            A.foot - 8 + i * 5 + Math.sin(k * 0.9 - t * 14 + i) * 4,
          ]),
          5,
          'agua',
          K.env(0.03, 1.2),
          i === 0,
        );
      s.a.x += Math.sin(t * 9) * 12 * K.env(0.05, 1.15);
      K.ghosts(0.1, 1.1, 3, 15, 'agua');
      K.rise('burbuja', 'agua', { n: 7, t0: 0, t1: 1.2, r: 6, life: 0.5 });
    },
  ),
  'sand-rush': ofAbility(
    1.3,
    7403,
    [
      [0.02, 'typeGround'],
      [0.1, 'statRise'],
    ],
    (_t, _s, A) => {
      K.winds('arena', {
        n: 7,
        t0: 0.02,
        t1: 1.1,
        w: 3,
        amp: 5,
        len: 0.25,
        y0: A.y - 50,
        y1: A.foot,
      });
      K.clouds('arena', { w: [A.x, A.foot - 8], t0: 0.02, t1: 1.2, n: 8, W: 160, H: 14, r: 12 });
      K.ghosts(0.15, 1.1, 4, 17, 'arena');
    },
  ),
  'quick-feet': ofAbility(
    1.2,
    7571,
    [
      [0.02, 'typeFlying'],
      [0.1, 'statRise'],
    ],
    (t, _s, A) => {
      for (let i = 0; i < 6; i++) {
        const u = (t * 4 + i / 6) % 1;
        K.gl(
          'pie',
          A.x + (i % 2 ? 20 : -20) + Math.sin(i) * 8,
          A.foot - 4 - Math.sin(u * Math.PI) * 14,
          9 * K.env(0.02, 1.1),
          0.2,
          'oro',
          1 - u * 0.5,
        );
      }
      K.winds('oro', { n: 4, t0: 0.05, t1: 1, w: 2, amp: 0, len: 0.22, y0: A.y, y1: A.foot });
      K.ghosts(0.1, 1, 3, 14, 'oro');
    },
  ),
  'compound-eyes': ofAbility(1.3, 7801, [[0.02, 'typeBug']], (t, _s, A, D) => {
    K.dk(0.35);
    const top = A.y + K.lower(A.y, 84 + 19 + 13);
    for (let i = 0; i < 7; i++) {
      const q = i ? (i / 6) * TAU : 0,
        R = i ? 24 : 0;
      K.gl(
        'hexa',
        A.x + Math.cos(q) * R,
        top - 84 + Math.sin(q) * R * 0.9,
        13 * out(span(t, 0.03 + i * 0.04, 0.2 + i * 0.04)) * (1 - span(t, 1.05, 1.2)),
        0,
        i % 2 ? 'bicho' : 'cura',
      );
    }
    K.ln(
      [
        [A.x, top - 84],
        [D.x, D.y],
      ],
      2,
      'cura',
      K.env(0.5, 1.1),
    );
    K.icon('diana', 'cura', 0.55, 1.2, { r: 18 });
  }),
  'no-guard': ofAbility(1.4, 7783, [[0.02, 'shatter']], () => {
    K.dk(0.5);
    for (const w of ['A', 'D'] as const) {
      K.icon('diana', 'rojo', 0.05, 1.3, { w, r: 24, spin: 1.5 });
      K.icon('escudo', 'metal', 0.02, 0.4, { w, r: 15, dy: -76 });
      const [x, y] = K.pos(w);
      K.hit(0.4, 'metal', {
        w: [x, y + K.lower(y, 76 + 15 * 1.35) - 76],
        n: 0,
        star: 22,
        ring: 40,
        sp: 10,
        shake: 1,
      });
    }
  }),
  'sand-veil': ofAbility(1.4, 7951, [[0.02, 'typeGround']], () => {
    K.fade('A', 0.25, 0.3, 1.1);
    K.clouds('arena', { w: 'A', t0: 0.02, t1: 1.35, n: 14, W: 140, H: 90, r: 15 });
  }),
  'snow-cloak': ofAbility(1.4, 8119, [[0.02, 'typeIce']], () => {
    K.fade('A', 0.25, 0.3, 1.1);
    K.clouds('viento', { w: 'A', t0: 0.02, t1: 1.35, n: 10, W: 130, H: 80, r: 14 });
    K.rain('copo', 'hielo', {
      w: 'A',
      t0: 0,
      t1: 1,
      n: 20,
      r: 7,
      fl: 0.6,
      h: 60,
      slant: 10,
      spin: 2,
      pop: 0,
    });
  }),
  'tangled-feet': ofAbility(1.4, 8318, [[0.02, 'daze']], (t, s) => {
    s.a.x += Math.sin(t * 7) * 30 * K.env(0.03, 1.3);
    s.a.rot = Math.sin(t * 7 + 1) * 0.3 * K.env(0.03, 1.3);
    K.ghosts(0.1, 1.2, 2, 20, 'oro');
    K.orbit('espiral', 'oro', { n: 2, R: 36, r: 9, dy: -64, sq: 0.28, t0: 0.03, t1: 1.35 });
  }),
  'wonder-skin': ofAbility(1.3, 8424, [[0.02, 'typeFairy']], (_t, _s, A) => {
    for (let i = 0; i < 12; i++)
      K.gl(
        'brillo',
        A.x + (rnd(i) - 0.5) * 100,
        A.y + (rnd(i + 5) - 0.5) * 100,
        11 * K.env(0.05 + i * 0.05, 0.45 + i * 0.05, 0.15, 0.2),
        0,
        i % 2 ? 'rosa' : 'aural',
      );
    K.tint('A', 'rosa', 0.4, 0.05, 1.2, 3);
  }),
  'early-bird': ofAbility(
    1.4,
    8530,
    [
      [0.02, 'jump'],
      [0.5, 'statusHealed'],
    ],
    (t, _s, A) => {
      const u = out(span(t, 0.03, 0.6));
      K.gl('bola', A.x + 60, mix(A.foot, A.y - 60, u), 17 * K.env(0.03, 1.3), 0, 'oro', 1, 1);
      K.lz([A.x + 60, A.y - 60], 'oro', 90, u * K.env(0.03, 1.3));
      K.icon('zeta', 'aural', 0.02, 0.4, { w: 'A', r: 12, dy: -74 });
      K.hop(0.5, 0.8, 20);
      K.sparks(0.5, A.x, A.y - 40, { n: 12, R: 70, c: 'oro' });
    },
  ),
  'run-away': ofAbility(1.2, 8605, [[0.02, 'moveFailed']], (t, s, A, _D, z) => {
    s.a.x -= z * 130 * inn(span(t, 0.25, 0.6)) * (1 - span(t, 0.9, 1.15));
    s.a.op = 1 - K.env(0.5, 1.12, 0.1, 0.2);
    K.clouds('arena', { w: [A.x, A.foot - 6], t0: 0.2, t1: 1.1, n: 7, W: 90, H: 10, r: 12 });
    K.icon('aviso', 'aural', 0.02, 0.3, { w: 'A', r: 14, dy: -82 });
  }),
} satisfies Record<string, OwnMove>;
