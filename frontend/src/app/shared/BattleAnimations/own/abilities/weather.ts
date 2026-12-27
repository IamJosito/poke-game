import type { OwnMove } from '../frame';
import { out, soft, span } from '../maths';
import { K, ofAbility } from '../pieces';
import { SCENERIES } from '../scenery';

/** The abilities that change the weather */
export default {
  drought: ofAbility(2, 217, [[0.02, 'typeFire']], (t) => {
    K.sky(SCENERIES.sun, out(span(t, 0.35, 1.9)));
    K.aura('n', { t0: 0.02, t1: 0.9, n: 24 });
    K.rings('oro', { t0: 0.1, n: 2, R1: 170 });
  }),
  'cloud-nine': ofAbility(1.5, 447, [[0.02, 'typeFlying']], (t, s) => {
    for (let i = 0; i < 6; i++) {
      const u = soft(span(t, 0.05, 1.1));
      K.pf(
        s.w / 2 + (i - 2.5) * 40 + (i - 2.5) * 120 * u,
        24 + (i % 2) * 12,
        24 * (1 - u * 0.4),
        1 - u,
        'viento',
        1,
      );
    }
    K.rings('viento', { t0: 0.1, n: 3, R1: 220, len: 0.7 });
    K.rise('pluma', 'viento', { n: 6, t0: 0.1, t1: 1.4, r: 8, spin: 1 });
  }),
} satisfies Record<string, OwnMove>;
