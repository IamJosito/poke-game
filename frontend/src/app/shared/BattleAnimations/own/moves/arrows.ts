import type { Material } from '../palettes';
import { K } from '../pieces';

/** [n] arrows over whoever attacks, one after another: its stats rise */
export const rise = (n: number, p: Material, t0: number, t1: number): void => {
  for (let i = 0; i < n; i++)
    K.icon('flecha', p, t0 + i * 0.07, t1, { w: 'A', dx: (i - (n - 1) / 2) * 24, dy: -84, r: 12 });
};

/** The same over the other one, downwards: its stats fall */
export const fall = (n: number, p: Material, t0: number, t1: number): void => {
  for (let i = 0; i < n; i++)
    K.icon('flecha', p, t0 + i * 0.07, t1, {
      q: Math.PI,
      dx: (i - (n - 1) / 2) * 24,
      dy: -58,
      r: 12,
    });
};
