import { span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';

/** A Pokémon gets rid of what held it. The moves that trap share it, as `<move>:free` */
export const trapFree = ofPieces(1, 8119, [[0.25, 'shatter']], (t, _s, _A, D) => {
  K.hit(0.25, 'luz', { n: 0, star: 0, ring: 90, sp: 18, push: 0, shake: 1 });
  for (let i = 0; i < 6; i++) {
    const u = span(t, 0.25, 0.75),
      q = (i / 6) * TAU;
    if (u > 0 && u < 1)
      K.ln(
        [
          [D.x + Math.cos(q) * (40 + 70 * u), D.y + Math.sin(q) * (34 + 50 * u)],
          [D.x + Math.cos(q + 0.4) * (40 + 80 * u), D.y + Math.sin(q + 0.4) * (34 + 56 * u)],
        ],
        4 * (1 - u),
        'arena',
      );
  }
  K.hop(0.25, 0.5, 12, 'D');
});
