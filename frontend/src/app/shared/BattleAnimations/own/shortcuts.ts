import { inn } from './maths';
import { Fuel, Glint, Material } from './palettes';
import { K } from './pieces';

type RunOptions = NonNullable<Parameters<typeof K.run>[4]>;
type HitOptions = NonNullable<Parameters<typeof K.hit>[2]>;
type Where = Parameters<typeof K.pos>[0];
type Point = [x: number, y: number];

/** What the moves of the `*More` files have in common. As in `K`, the names are those of the design */
export const X = {
  /** Runs into the other one, gets there at [T] and goes back. `in` is how long it takes to arrive and `stay`, how long it stays */
  R(T: number, o: RunOptions & { in?: number; stay?: number } = {}): void {
    const { in: arrives = 0.3, stay = 0.4, ...run } = o;
    K.run(T - arrives, T, T + stay, T + stay + 0.34, { e: inn, back: 8, ...run });
  },
  /** The blow of the strongest moves */
  big(T: number, p: Material, o: HitOptions = {}): void {
    K.hit(T, p, {
      len: 0.55,
      R: 145,
      n: 34,
      size: 16,
      star: 74,
      ring: 125,
      flash: 0.5,
      shake: 9,
      push: 18,
      ...o,
    });
  },
  /** A blow that bursts into flames */
  fh(T: number, R = 100, o: HitOptions & { p?: Fuel } = {}): void {
    const { p = 'n', ...hit } = o;
    const [x, y] = K.pos(hit.w ?? 'D');
    K.hit(T, 'lucha', { n: 0, star: R * 0.45, ring: R * 0.8, ...hit });
    K.burst(T, x, y, { n: Math.round(R / 4), R, size: 8 + R / 16, life: 0.55, p });
  },
  /** [n] arrows over [w]: its stats rise */
  up(n: number, p: Material, t0: number, t1 = t0 + 0.7, w: Where = 'A'): void {
    for (let i = 0; i < n; i++)
      K.icon('flecha', p, t0 + i * 0.06, t1, { w, dx: (i - (n - 1) / 2) * 22, dy: -82, r: 12 });
  },
  /** The same downwards: its stats fall */
  down(n: number, p: Material, t0: number, t1 = t0 + 0.6, w: Where = 'D'): void {
    for (let i = 0; i < n; i++)
      K.icon('flecha', p, t0 + i * 0.06, t1, {
        w,
        q: Math.PI,
        dx: (i - (n - 1) / 2) * 22,
        dy: -62,
        r: 12,
      });
  },
  /** The attacker is hurt by its own move */
  recoil(T: number, p: Glint = 'luz'): void {
    K.blinkA(T, T + 0.35);
    const [x, y] = K.pos('A');
    K.sparks(T, x, y, { n: 12, R: 54, c: p });
  },
  /** The points of an arc of radius [R], from the angle [q0] to [q1]; [sq] flattens it */
  arc: (x: number, y: number, R: number, q0: number, q1: number, sq = 1, n = 20): Point[] =>
    Array.from({ length: n + 1 }, (_, i) => {
      const q = q0 + ((q1 - q0) * i) / n;
      return [x + Math.cos(q) * R, y + Math.sin(q) * R * sq];
    }),
};
