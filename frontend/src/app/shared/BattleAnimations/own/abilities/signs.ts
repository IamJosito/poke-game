import type { Figure } from '../figures';
import type { Material } from '../palettes';
import { K } from '../pieces';

/** The arrows of a stat that rises, over the one with the ability */
export function rises(n: number, colour: Material, t0: number, t1: number): void {
  for (let i = 0; i < n; i++)
    K.icon('flecha', colour, t0 + i * 0.06, t1, {
      w: 'A',
      dx: (i - (n - 1) / 2) * 22,
      dy: -82,
      r: 12,
    });
}

/** What the ability does not let in, crossed out over the one with it */
export function rejects(figure: Figure, colour: Material, t0: number): void {
  K.icon(figure, colour, t0, t0 + 0.8, { w: 'A', r: 17, dy: -78, mode: 'shake' });
  const [x, y] = K.pos('A');
  K.ln(
    [
      [x - 20, y - 98],
      [x + 20, y - 58],
    ],
    5 * K.env(t0 + 0.2, t0 + 0.8, 0.08, 0.1),
    'rojo',
  );
}
