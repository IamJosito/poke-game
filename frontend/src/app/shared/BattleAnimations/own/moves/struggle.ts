import type { OwnMove } from '../frame';
import { rnd } from '../maths';
import { K, ofPieces } from '../pieces';

/** What is left to do without PP, of no type */
export default {
  struggle: ofPieces(
    1.6,
    7920,
    [
      [0.15, 'typeNormal'],
      [0.46, 'blow'],
      [0.62, 'blow'],
      [0.78, 'heavyBlow'],
      [1.15, 'damage'],
    ],
    (t, s, A, D) => {
      K.dk(0.3);
      K.sway(0.02, 0.3, 4, 60);
      K.run(0.2, 0.4, 1, 1.35, { gap: 44 });
      s.a.rot += Math.sin(t * 26) * 0.4 * K.env(0.38, 0.95, 0.05, 0.1);
      [0.46, 0.62, 0.78].forEach((q, i) =>
        K.hit(q, 'luz', {
          w: [D.x + (i - 1) * 22, D.y + (rnd(i) - 0.5) * 40],
          n: 0,
          star: 32 + i * 6,
          ring: 36,
          sp: 8,
        }),
      );
      K.sparks(1.15, A.x, A.y, { n: 12, R: 50, c: 'r' });
    },
  ),
} as Record<string, OwnMove>;
