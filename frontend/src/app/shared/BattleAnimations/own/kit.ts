import { Frame } from './frame';
import { cl, mix, out, rnd, span, TAU } from './maths';
import { Fuel, Glint, Material } from './palettes';

/** A place and the height of whoever is there */
export type Spot = [x: number, y: number, h: number];

interface BurstOptions {
  n?: number;
  R?: number;
  size?: number;
  life?: number;
  /** Where it goes and how wide it opens */
  ang?: number;
  open?: number;
  lift?: number;
  seed?: number;
  p?: Fuel;
  b?: number | boolean;
}

interface SparkOptions {
  n?: number;
  R?: number;
  life?: number;
  ang?: number;
  open?: number;
  fall?: number;
  c?: Glint;
  seed?: number;
  size?: number;
}

interface BangOptions {
  len?: number;
  star?: number;
  ring?: number;
  c?: Glint;
  shake?: number;
  flash?: number;
  light?: string;
  sp?: Material;
}

/** A flame: [r] its size, [a] its age from 0 to 1, [p] its fuel and [b] behind the Pokémon */
export function F(
  s: Frame,
  x: number,
  y: number,
  r: number,
  a: number,
  p: Fuel = 'n',
  b: number | boolean = 0,
): void {
  if (a >= 0 && a < 1 && r > 0.7) (b ? s.back : s.front).fire.push([x, y, r, a, p]);
}

/** A burst of flames */
export function burst(s: Frame, t0: number, x: number, y: number, o: BurstOptions = {}): void {
  const {
    n = 18,
    R = 60,
    size = 13,
    life = 0.5,
    ang = 0,
    open = TAU,
    lift = 20,
    seed = 0,
    p = 'n',
    b = 0,
  } = o;
  for (let i = 0; i < n; i++) {
    const a = (s.t - t0 - rnd(i + seed) * 0.05) / (life * (0.6 + 0.6 * rnd(i + seed + 90)));
    if (a <= 0 || a >= 1) continue;
    const q = ang + (rnd(i + seed + 31) - 0.5) * open,
      d = R * out(a) * (0.3 + 0.8 * rnd(i + seed + 57));
    F(
      s,
      x + Math.cos(q) * d,
      y + Math.sin(q) * d * 0.85 - lift * a * a,
      size * (0.6 + 0.7 * rnd(i + seed + 12)) * Math.min(1, a * 8) * (1 - a) ** 0.7,
      a,
      p,
      b,
    );
  }
}

/** Fire that burns in place; [e] how much, from 0 to 1 */
export function flames(
  s: Frame,
  x: number,
  y: number,
  w: number,
  h: number,
  n: number,
  size: number,
  e: number,
  seed = 0,
  p: Fuel = 'n',
  b: number | boolean = 0,
): void {
  if (e <= 0) return;
  for (let i = 0; i < n; i++) {
    const a = (s.t * (1.5 + rnd(i + seed) * 0.9) + rnd(i + seed + 40)) % 1,
      k = rnd(i + seed + 80) - 0.5;
    F(
      s,
      x + k * w * (1 - a * 0.45),
      y - a * h * (0.55 + 0.6 * rnd(i + seed + 20)) * (0.4 + 0.6 * e) * (1 - Math.abs(k)),
      size * e * (1 - a) ** 0.6 * (0.7 + 0.5 * rnd(i + seed + 60)),
      a * 0.9,
      p,
      b,
    );
  }
}

export function sparks(s: Frame, t0: number, x: number, y: number, o: SparkOptions = {}): void {
  const {
    n = 20,
    R = 80,
    life = 0.5,
    ang = 0,
    open = TAU,
    fall = 34,
    c = 'f',
    seed = 0,
    size = 3.2,
  } = o;
  for (let i = 0; i < n; i++) {
    const a = (s.t - t0) / (life * (0.6 + 0.8 * rnd(i + seed)));
    if (a > 0 && a < 1) {
      const q = ang + (rnd(i + seed + 7) - 0.5) * open,
        r = R * out(a) * (0.4 + 0.7 * rnd(i + seed + 3));
      s.front.spark.push([
        x + Math.cos(q) * r,
        y + Math.sin(q) * r * 0.85 + a * a * fall,
        size * (1 - a),
        c,
      ]);
    }
  }
}

export function embers(
  s: Frame,
  t0: number,
  t1: number,
  x: number,
  y: number,
  w: number,
  h: number,
  n: number,
  c: Glint = 'f',
): void {
  for (let i = 0; i < n; i++) {
    const a = (s.t - mix(t0, t1, i / n)) / (0.45 + 0.3 * rnd(i));
    if (a > 0 && a < 1)
      s.front.spark.push([
        x + (rnd(i + 5) - 0.5) * w + Math.sin(a * 6 + i) * 5,
        y - a * h * (0.6 + 0.6 * rnd(i + 9)),
        2.8 * (1 - a),
        c,
      ]);
  }
}

/** The attacker goes towards the other one ([u] from 0 to 1) and stays in front of it */
export function go(s: Frame, u: number, arc = 0, gap = 58): Spot {
  const { A, D, dir } = s;
  s.a.x = (D.x - dir * gap - A.x) * u;
  s.a.y = (D.foot - A.foot) * u - arc * Math.sin(Math.PI * cl(u));
  s.a.s = mix(1, D.h / A.h, cl(u));
  return at(s);
}

/** The middle of the attacker and its height, wherever it has gone */
export function at(s: Pick<Frame, 'A' | 'a'>): Spot {
  return [s.A.x + s.a.x, s.A.foot + s.a.y - (s.A.h * s.a.s) / 2, s.A.h * s.a.s];
}

export function hurt(s: Frame, t0: number, t1: number, push = 10): void {
  const t = s.t;
  if (t < t0 || t > t1) return;
  s.d.x += s.dir * push * Math.sin(Math.PI * span(t, t0, t1)) + Math.sin(t * 80) * 2.2;
  s.d.hit = Math.floor((t - t0) * 12) % 2 ? 0.6 : 0;
}

export function dim(s: Frame, v: number, a: number, b: number, c: number, d: number): void {
  s.dim = Math.max(s.dim, v * span(s.t, a, b) * (1 - span(s.t, c, d)));
}

export function light(s: Frame, x: number, y: number, r: number, c: string, a: number): void {
  s.light.push([x, y, r, c, a]);
}

export function bang(s: Frame, t0: number, x: number, y: number, o: BangOptions = {}): void {
  const {
      len = 0.4,
      star = 50,
      ring = 70,
      c = 'f',
      shake = 5,
      flash = 0,
      light: colour = '255,150,60',
    } = o,
    h = (s.t - t0) / len;
  if (h <= 0 || h >= 1) return;
  if (star) s.front.star.push([x, y, star * out(cl(h * 2)), 1 - h, o.sp]);
  if (ring) s.front.ring.push([x, y, 12 + ring * out(h), 1, 1 - h, c]);
  light(s, x, y, 150, colour, 1 - h);
  s.shake = Math.max(s.shake, shake * (1 - h));
  s.flash = Math.max(s.flash, flash * (1 - h * 3));
}

/** The points of a bolt of lightning */
export function boltPts(
  seed: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  n: number,
  amp: number,
): [x: number, y: number][] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n,
      k = i && i < n ? (rnd(seed + i * 3.7) - 0.5) * amp * (i % 2 ? 1 : -1.4) : 0;
    return [mix(x0, x1, u) + k, mix(y0, y1, u) + (i && i < n ? (rnd(seed + i) - 0.5) * 8 : 0)];
  });
}
