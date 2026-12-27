import type { OwnMove } from '../frame';
import { inn, mix, span } from '../maths';
import { K, ofAbility } from '../pieces';

/** Those that give HP back or cure a status */
export default {
  regenerator: ofAbility(
    1.4,
    12260,
    [
      [0.02, 'typeGrass'],
      [0.3, 'healing'],
    ],
    (t, _s, A) => {
      K.dk(0.2);
      for (let k = 0; k < 2; k++)
        K.ln(
          Array.from({ length: 19 }, (_, i) => [
            A.x + Math.sin((i / 18) * 9 - t * 8 + k * Math.PI) * 26,
            A.foot - (i / 18) * 134,
          ]),
          3.4,
          k ? 'cura' : 'rosa',
          K.env(0.03, 1.3),
        );
      K.heal(0.3, 1.35);
    },
  ),
  'natural-cure': ofAbility(
    1.4,
    12428,
    [
      [0.02, 'typeGrass'],
      [0.2, 'statusHealed'],
    ],
    () => {
      K.rise('hoja', 'planta', { n: 10, t0: 0, t1: 1.3, r: 8, spin: 3, life: 0.6 });
      K.rings('cura', { t0: 0.2, n: 2 });
      K.tint('A', 'cura', 0.4, 0.2, 1.2, 3);
      K.icon('mas', 'cura', 0.4, 1.3, { w: 'A', r: 15, dy: -82 });
    },
  ),
  'shed-skin': ofAbility(
    1.4,
    12472,
    [
      [0.02, 'moveFailed'],
      [0.3, 'statusHealed'],
    ],
    (t, s, _A, _D, z) => {
      s.ghost.push({
        x: -z * 46 * span(t, 0.3, 0.9),
        y: 10 * span(t, 0.3, 0.9),
        op: 0.7 * K.env(0.25, 1.1, 0.05, 0.4),
        tint: ['#eed8a0', 0.8],
      });
      K.sway(0.02, 0.3, 4, 60);
      K.hit(0.3, 'luz', { w: 'A', n: 0, star: 0, ring: 80, sp: 20, shake: 1 });
      K.rise('brillo', 'cura', { t0: 0.3, t1: 1.3, n: 9, life: 0.5 });
    },
  ),
  hydration: ofAbility(
    1.4,
    12609,
    [
      [0.02, 'typeWater'],
      [0.4, 'statusHealed'],
    ],
    (t, _s, A) => {
      K.gl(
        'gota',
        A.x,
        mix(-10, A.y - 60, inn(span(t, 0.02, 0.35))),
        18 * (1 - span(t, 0.35, 0.42)),
        0,
        'agua',
      );
      K.hit(0.36, 'agua', { w: 'A', n: 14, R: 70, star: 0, ring: 80, sp: 16, shake: 1 });
      K.rings('agua', { t0: 0.4, n: 3, sq: 0.4 });
      K.icon('mas', 'cura', 0.6, 1.32, { w: 'A', r: 15, dy: -82 });
    },
  ),
  'rain-dish': ofAbility(
    1.4,
    12746,
    [
      [0.02, 'typeWater'],
      [0.45, 'healing'],
    ],
    (_t, _s, A) => {
      K.rain(null, 'agua', { w: 'A', n: 30, t0: 0, t1: 0.9, r: 1.8, W: 120, h: 130, slant: 20 });
      K.ln(
        Array.from({ length: 13 }, (_, i) => [
          A.x + Math.cos((i / 12) * Math.PI) * 40,
          A.y - 70 + Math.sin((i / 12) * Math.PI) * 12,
        ]),
        5,
        'aural',
        K.env(0.05, 1.2),
      );
      K.heal(0.45, 1.35, 'A', 'agua');
    },
  ),
  'ice-body': ofAbility(
    1.4,
    12852,
    [
      [0.02, 'typeIce'],
      [0.5, 'healing'],
    ],
    () => {
      K.orbit('copo', 'hielo', { n: 6, R: 60, r: 10, spin: 1.5, t0: 0.02, t1: 1.1, close: 1 });
      K.tint('A', 'hielo', 0.5, 0.1, 1.2, 3);
      K.heal(0.5, 1.35, 'A', 'hielo');
    },
  ),
} satisfies Record<string, OwnMove>;
