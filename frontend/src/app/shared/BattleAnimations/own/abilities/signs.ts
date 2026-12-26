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

/** How far up what is rejected reaches, for what goes along with it */
export const REJECTED = 78 + 17 * 1.35;

/** What the ability does not let in, crossed out over the one with it for [len] seconds */
export function rejects(figure: Figure, colour: Material, t0: number, len = 0.8): void {
  K.icon(figure, colour, t0, t0 + len, { w: 'A', r: 17, dy: -78, mode: 'shake' });
  const [x, high] = K.pos('A');
  // It comes down with the icon
  const y = high + K.lower(high, REJECTED);
  K.ln(
    [
      [x - 20, y - 98],
      [x + 20, y - 58],
    ],
    5 * K.env(t0 + 0.2, t0 + len, 0.08, 0.1),
    'rojo',
  );
}

/** What the ability is, over the one with it */
export function emblem(
  figure: Figure,
  colour: Material,
  t0: number,
  t1: number,
  o: Parameters<typeof K.icon>[4] = {},
): void {
  K.icon(figure, colour, t0, t1, { w: 'A', r: 18, dy: -82, ...o });
}

/** The one with the ability is touched, and the other one is hurt by it */
export function strikesBack(colour: Material): void {
  K.hit(0.12, 'luz', { w: 'A', n: 0, star: 26, ring: 30, push: 0, shake: 2 });
  K.hit(0.35, colour, { w: 'D', n: 5, star: 34, ring: 46, sp: 10, push: 5 });
}
