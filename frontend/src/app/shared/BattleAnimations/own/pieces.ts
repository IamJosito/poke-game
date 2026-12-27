import {
  Body,
  Cue,
  Draw,
  Fighter,
  Frame,
  frameAt,
  Marks,
  newBody,
  newMarks,
  OwnMove,
  SCENERY,
  Scenery,
} from './frame';
import { Figure } from './figures';
import * as kit from './kit';
import { cl, inn, mix, out, rnd, soft, span, TAU } from './maths';
import { Fuel, isMaterial, LIGHTS as LC, Material, P5 } from './palettes';

const { at, bang, boltPts, burst, dim, F, flames, go, hurt, light, sparks } = kit;

type Point = [x: number, y: number];
type Spot = kit.Spot;
/** The attacker, the defender, the mouth of the attacker, the middle of the scene or a point */
type Target = 'A' | 'D' | 'M' | 'C' | Point | Spot;
/** Whether it goes behind the Pokémon */
type Side = number | boolean;

/**
 * The settings of the pieces, each with its own default. The most common: `t0` and `t1`, from when
 * to when; `w`, where; `to`, where to; `n`, how many; `r`, their radius; `R`, how far they get;
 * `k`, which figure; and `b`, behind the Pokémon
 */
interface PieceOptions {
  L?: number;
  R?: number;
  R0?: number;
  R1?: number;
  W?: number;
  H?: number;
  a?: number;
  again?: number;
  amp?: number;
  arc?: number;
  back?: number;
  c?: number;
  close?: number;
  d?: number;
  dist?: number;
  down?: number;
  dq?: number;
  dx?: number;
  dy?: number;
  f?: number;
  face?: number;
  fl?: number;
  gap?: number;
  grow?: number;
  h?: number;
  hold?: number;
  jag?: number;
  len?: number;
  life?: number;
  n?: number;
  over?: number;
  pop?: number;
  q?: number;
  r?: number;
  r0?: number;
  r1?: number;
  ring?: number;
  rise?: number;
  rot?: number;
  rows?: number;
  s?: number;
  sep?: number;
  size?: number;
  slant?: number;
  spd?: number;
  spin?: number;
  spr?: number;
  sq?: number;
  sway?: number;
  t0?: number;
  t1?: number;
  tail?: number;
  turns?: number;
  tw?: number;
  up?: number;
  wave?: number;
  wob?: number;
  x?: number;
  w?: Target;
  to?: Target;
  from?: Target;
  k?: Figure;
  p?: Material;
  b?: Side;
  mode?: 'pop' | 'float' | 'shake' | 'beat';
  e?: (part: number) => number;
}

interface HitOptions {
  w?: Target;
  R?: number;
  n?: number;
  size?: number;
  star?: number;
  ring?: number;
  push?: number;
  flash?: number;
  shake?: number;
  len?: number;
  a?: number;
  open?: number;
  sp?: number;
  lift?: number;
  c?: Material;
}

/**
 * What the pieces draw on, set by `ofPieces` for each instant. It is shared because the
 * animations of the design call them without naming it, and nothing is kept between instants
 */
let S: Frame,
  A: Fighter,
  D: Fighter,
  z: number,
  t: number,
  N: number,
  sd: number,
  inside: boolean,
  PA: Body,
  PD: Body;

/** What the outline of a figure and its bob take up, besides its radius */
const EDGE = 3;

const env = (a: number, b: number, i = 0.12, o = 0.2): number =>
  span(t, a, a + i) * (1 - span(t, b - o, b));
const pos = (w: Target): Spot =>
  w === 'A'
    ? at({ A, a: PA })
    : w === 'D'
      ? [D.x + PD.x, D.y + PD.y, D.h]
      : w === 'M'
        ? [A.mx + PA.x, A.my + PA.y, 20]
        : w === 'C'
          ? [S.w / 2, S.h / 2, 100]
          : [w[0], w[1], 90];
const bod = (w: Target): Body => (w === 'A' ? S.a : S.d);
const foot = (w: Target): Spot =>
  w === 'A'
    ? [A.x + PA.x, A.foot + PA.y, A.h * PA.s]
    : Array.isArray(w)
      ? [w[0], w[1], 90]
      : [D.x, D.foot, D.h];
const push = <M extends keyof Marks>(l: M, b: Side, v: Marks[M][number]): void =>
  void ((b ? S.back : S.front)[l] as Marks[M][number][]).push(v);
const ang = (): number => Math.atan2(D.y - A.my, D.x - A.mx);
/** The most an icon of radius [r] takes up while it pops and beats */
const grown = (r: number, beats: boolean): number => r * 1.35 * (beats ? 1.14 : 1);

/**
 * How far down goes what reaches [reach] units over [y], for it not to be cut off by the top of the
 * scene. Nothing where it fits, nor in the animations that are not `ofAbility`
 */
const lower = (y: number, reach: number): number => (inside ? Math.max(0, reach + EDGE - y) : 0);
const PIECES = {
  env,
  pos,
  foot,
  ang,
  lower,
  lz: (w: Target, p: Fuel, r = 120, a = 1): void => {
    const [x, y] = pos(w);
    light(S, x, y, r, LC[p], a);
  },
  dk: (v = 0.4, e = N): void => dim(S, v, 0.04, 0.32, e - 0.45, e - 0.05),
  tint: (w: Target, p: string, a: number, t0: number, t1: number, n = 2): void => {
    const e = env(t0, t1);
    if (e > 0) bod(w).tint = [isMaterial(p) ? P5[p][n] : p, a * e];
  },
  wash: (p: Fuel, a: number, t0: number, t1: number, m?: string): void => {
    const e = env(t0, t1, 0.2, 0.3);
    if (e > 0) S.wash = [LC[p], a * e, m];
  },
  quake: (t0: number, t1: number, v = 4): void => {
    const e = env(t0, t1, 0.05, 0.3);
    if (e > 0) S.shake = Math.max(S.shake, v * e);
  },
  gl: (
    k: Figure,
    x: number,
    y: number,
    r: number,
    q: number,
    p: Material,
    a = 1,
    b: Side = 0,
    fl = 1,
  ): void => push('gl', b, [k, x, y, r, q, p, a, fl]),
  ln: (P: Point[], w: number, p: Material, a = 1, b: Side = 0): void => push('ln', b, [P, w, p, a]),
  pf: (x: number, y: number, r: number, a: number, p: Material, b: Side = 0): void =>
    push('puff', b, [x, y, r, a, p]),
  // impacto en D (o en w)
  hit(t0: number, p: Material = 'luz', o: HitOptions = {}): void {
    const {
        w = 'D',
        R = 78,
        n = 14,
        size = 10,
        star = 46,
        ring = 62,
        push: u = 11,
        flash = 0,
        shake = 4.5,
        len = 0.4,
        a = z > 0 ? 0 : Math.PI,
        open = TAU,
        sp = 14,
        lift = 16,
        c = p,
      } = o,
      [x, y] = pos(w);
    bang(S, t0, x, y, { len, star, ring, c: p, sp: p, shake, flash, light: LC[p] });
    if (n) burst(S, t0, x, y, { n, R, size, ang: a, open, p, lift, seed: sd });
    if (sp) sparks(S, t0, x, y, { n: sp, R: R * 1.25, ang: a, open, c, seed: sd });
    if (u && w === 'D') hurt(S, t0, t0 + 0.5, u);
  },
  blink: (t0: number, t1: number, p = 6): void => hurt(S, t0, t1, p),
  blinkA: (t0: number, t1: number): void => {
    if (t > t0 && t < t1) {
      S.a.x += Math.sin(t * 80) * 2.4;
      S.a.hit = Math.floor((t - t0) * 12) % 2 ? 0.6 : 0;
    }
  },
  // carrera de A hasta D y vuelta
  run(t0: number, t1: number, t2: number, t3: number, o: PieceOptions = {}): void {
    const { arc = 14, gap = 62, back = 0, e = out } = o;
    go(S, e(span(t, t0, t1)) * (1 - soft(span(t, t2, t3))), arc, gap);
    S.a.x -= z * back * Math.sin(Math.PI * span(t, 0, t0 + 0.06));
  },
  hop: (t0: number, t1: number, h = 14, w: Target = 'A'): void => {
    bod(w).y -= h * Math.sin(Math.PI * span(t, t0, t1));
  },
  sway: (t0: number, t1: number, d = 8, f = 18, w: Target = 'A'): void => {
    const e = env(t0, t1);
    if (e > 0) bod(w).x += Math.sin(t * f) * d * e;
  },
  spin: (t0: number, t1: number, n = 1, w: Target = 'A'): void => {
    if (t > t0 && t < t1) bod(w).rot = z * TAU * n * soft(span(t, t0, t1));
  },
  lean: (t0: number, t1: number, q = 0.3, w: Target = 'A'): void => {
    bod(w).rot += z * q * Math.sin(Math.PI * span(t, t0, t1));
  },
  size: (w: Target, k: number, t0: number, t1: number): void => {
    bod(w).s *= mix(1, k, env(t0, t1, 0.15, 0.2));
  },
  ghosts: (t0: number, t1: number, n = 3, dx = 16, p: Material = 'viento'): void => {
    const e = env(t0, t1, 0.05, 0.1);
    if (e > 0)
      for (let i = 1; i <= n; i++)
        S.ghost.push({
          x: S.a.x - z * dx * i,
          y: S.a.y + i * 3,
          s: S.a.s,
          op: e * (0.55 - i * 0.13),
          tint: [P5[p][3], 0.7],
        });
  },
  // carga: chispas que entran en w
  gather(p: Material, t0: number, t1: number, o: PieceOptions = {}): void {
    const { w = 'A', R = 90, n = 18, r = 3, k } = o,
      [x, y] = pos(w),
      e = env(t0, t1, 0.15, 0.1);
    if (e <= 0) return;
    for (let i = 0; i < n; i++) {
      const a = (t * 2 + rnd(i + sd)) % 1,
        q = rnd(i + 8 + sd) * TAU,
        d = R * (1 - a);
      if (k)
        push('gl', 0, [
          k,
          x + Math.cos(q) * d,
          y + Math.sin(q) * d * 0.8,
          r * (0.4 + a),
          q,
          p,
          e,
          1,
        ]);
      else S.front.spark.push([x + Math.cos(q) * d, y + Math.sin(q) * d * 0.8, r * a * e, p]);
    }
    light(S, x, y, R, LC[p], e * 0.8);
  },
  // chorro continuo
  jet(p: Fuel, o: PieceOptions = {}): void {
    const {
        t0 = 0.3,
        t1 = 1.2,
        n = 44,
        r0 = 5,
        r1 = 17,
        spr = 34,
        arc = 8,
        life = 0.6,
        amp = 0,
        f = 14,
        w = 'M',
        to = 'D',
        up = 30,
        k,
        b,
      } = o,
      [x0, y0] = pos(w),
      [x1, y1] = pos(to);
    for (let i = 0; i < n; i++) {
      const a = (t - mix(t0, t1, i / n)) / life;
      if (a < 0 || a > 1) continue;
      const u = Math.min(1, a * 1.5),
        l = cl((a - 0.66) / 0.34),
        v = Math.sin(u * f - t * 9) * amp * Math.sin(Math.PI * u),
        x = mix(x0, x1, u) + (rnd(i + 50 + sd) - 0.5) * 60 * l,
        y =
          mix(y0, y1, u) -
          Math.sin(u * Math.PI) * arc +
          (rnd(i + sd) - 0.5) * spr * u -
          l * up * (rnd(i + 3) - 0.2) +
          v,
        r = mix(r0, r1, Math.sqrt(u)) * (1 - l * 0.85);
      if (k) push('gl', !!b, [k, x, y, r, a * 9 + i, p as Material, 1]);
      else F(S, x, y, r, a, p, b);
    }
    const L = env(t0, t1 + 0.3);
    light(S, mix(x0, x1, span(t, t0, t0 + 0.4)), mix(y0, y1, span(t, t0, t0 + 0.4)), 130, LC[p], L);
  },
  // una bola con cola de A a D; devuelve la posición
  ball(p: Fuel, t0: number, t1: number, o: PieceOptions = {}): Point {
    const {
        r = 15,
        arc = 0,
        w = 'M',
        to = 'D',
        tail = 8,
        grow = 0.2,
        wob = 0,
        k,
        spin = 8,
        e = inn,
        gap = 0.035,
        hold = 0,
      } = o,
      [x0, y0] = pos(w),
      [x1, y1] = pos(to),
      u0 = span(t, t0, t1),
      g = grow ? span(t, t0 - grow, t0) : 1,
      Q = (v: number): Point => [
        mix(x0, x1, v),
        mix(y0, y1, v) - Math.sin(v * Math.PI) * arc + Math.sin(v * 12) * wob,
      ];
    if (g <= 0 || t > t1 + hold) return Q(1);
    const u = e(u0),
      c = Q(u);
    for (let j = tail; j >= 0; j--) {
      const v = u - j * gap;
      if (v < 0) continue;
      F(S, ...Q(v), r * g * (1 - j / (tail + 2)), 0.05 + j * 0.09, p);
    }
    if (k) push('gl', 0, [k, ...c, r * g, t * spin * z, p as Material, 1]);
    light(S, ...c, r * 5, LC[p], g);
    return c;
  },
  // varios proyectiles con figura
  shots(k: Figure, p: Material, o: PieceOptions = {}): void {
    const {
        n = 5,
        t0 = 0.2,
        gap = 0.12,
        fl = 0.38,
        arc = 16,
        r = 9,
        spin = 0,
        spr = 46,
        tail = 0,
        w = 'M',
        to = 'D',
        pop = 1,
        face = 1.57,
        e = (v: number) => v,
      } = o,
      [x0, y0] = pos(w),
      [x1, y1] = pos(to);
    for (let i = 0; i < n; i++) {
      const T = t0 + i * gap,
        u = (t - T) / fl,
        X = x1 + (rnd(i + sd + 1) - 0.5) * spr,
        Y = y1 + (rnd(i + sd + 9) - 0.5) * spr,
        Q = (v: number): Point => [
          mix(x0, X, v),
          mix(y0, Y, v) - Math.sin(v * Math.PI) * arc * (i % 2 ? 1 : 0.5),
        ];
      if (u > 0 && u < 1) {
        const a = Q(e(u)),
          b = Q(e(Math.min(1, u + 0.04)));
        for (let j = tail; j > 0; j--)
          if (u - j * 0.05 > 0)
            F(S, ...Q(e(u - j * 0.05)), r * 0.7 * (1 - j / (tail + 1)), 0.2 + j * 0.1, p);
        push('gl', 0, [
          k,
          ...a,
          r,
          spin ? t * spin + i : Math.atan2(b[1] - a[1], b[0] - a[0]) + face,
          p,
          1,
          1,
        ]);
      }
      if (pop && u >= 1) {
        sparks(S, T + fl, X, Y, { n: 6, R: 34 * pop, life: 0.3, c: p, seed: i * 7 });
        if (u < 1.35)
          push('star', 0, [X, Y, (17 * pop * (1.35 - u)) / 0.35 + 5, (1.35 - u) / 0.35, p]);
      }
    }
    if (pop) hurt(S, t0 + fl, t0 + fl + (n - 1) * gap + 0.25, 5);
    light(S, x1, y1, 100, LC[p], env(t0 + fl, t0 + fl + n * gap + 0.2) * 0.7);
  },
  // caída sobre una zona
  rain(
    k: Figure | null,
    p: Material,
    o: Omit<PieceOptions, 'w'> & { w?: Target | 'all' } = {},
  ): void {
    const {
        n = 20,
        t0 = 0.2,
        t1 = 1.2,
        r = 9,
        w = 'D',
        W = 130,
        fl = 0.34,
        slant = 40,
        spin = 0,
        q = 0,
        pop = 1,
        b = 0,
        h = 150,
      } = o,
      [x, y] = w === 'all' ? [S.w / 2, S.h - 38] : foot(w),
      X = w === 'all' ? S.w + 48 : W;
    for (let i = 0; i < n; i++) {
      const T = mix(t0, t1, i / n),
        u = (t - T) / fl,
        gx = x + (rnd(i + sd) - 0.5) * X,
        gy =
          w === 'all' ? (130 + rnd(i + 30) * 110) * (S.h / 238) : y - 10 + (rnd(i + 30) - 0.5) * 20;
      if (u > 0 && u < 1) {
        const Y = gy - (1 - u) * (h + 60),
          xx = gx - z * slant * (1 - u);
        k
          ? push('gl', b, [k, xx, Y, r, q + t * spin, p, 1])
          : push('ln', b, [
              [
                [xx, Y],
                [xx - z * slant * 0.14, Y - 22],
              ],
              r,
              p,
              1,
            ]);
      }
      if (pop && u >= 1 && u < 2) {
        sparks(S, T + fl, gx, gy, {
          n: 4,
          R: 22 * pop,
          ang: -1.57,
          open: 2.4,
          life: 0.3,
          c: p,
          seed: i,
        });
      }
    }
  },
  // giran alrededor de w
  orbit(k: Figure | null, p: Material, o: PieceOptions = {}): void {
    const {
        w = 'A',
        n = 6,
        R = 62,
        sq = 0.32,
        spd = 5,
        t0 = 0.1,
        t1 = N,
        r = 9,
        rise = 0,
        dy = 0,
        spin = 0,
        close = 0,
        q = 0,
      } = o,
      [x, y] = pos(w),
      e = env(t0, t1, 0.2, 0.25);
    if (e <= 0) return;
    const c = 1 - close * inn(span(t, t0, t1));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + t * spd * z,
        Z = Math.sin(a),
        Y = y + dy + Z * R * sq * c - rise * ((t * 0.8 + i / n) % 1) * 60 + rise * 30,
        X = x + Math.cos(a) * R * c;
      k
        ? push('gl', Z < 0, [
            k,
            X,
            Y,
            r * e * (1 + Z * 0.15),
            q + spin * t + (spin ? i : 0),
            p,
            1,
            1,
          ])
        : F(S, X, Y, r * e, 0.15, p, Z < 0 ? 1 : 0);
    }
    light(S, x, y, R * 1.5, LC[p], e * 0.6);
  },
  // suben desde los pies de w
  rise(k: Figure | null, p: Material, o: PieceOptions = {}): void {
    const {
        w = 'A',
        n = 14,
        t0 = 0.1,
        t1 = N,
        W = 100,
        h = 110,
        r = 7,
        sway = 8,
        q = 0,
        spin = 0,
        life = 0.7,
        down = 0,
        b = 0,
      } = o,
      [x, y] = foot(w);
    for (let i = 0; i < n; i++) {
      const a = (t - mix(t0, t1 - life, rnd(i + sd + 2))) / life;
      if (a <= 0 || a >= 1) continue;
      const v = down ? 1 - a : a,
        X = x + (rnd(i + sd + 60) - 0.5) * W + Math.sin(a * 6 + i) * sway,
        Y = y - 8 - v * h * (0.7 + 0.5 * rnd(i + 4)),
        R = r * Math.sin(Math.PI * Math.min(1, a * 1.15 + 0.08));
      k
        ? push('gl', b || i % 3 === 0, [k, X, Y, R, q + spin * t + (spin ? i : 0), p, 1])
        : F(S, X, Y, R, a, p, i % 3 === 0 ? 1 : 0);
    }
    light(S, x, y - 40, 110, LC[p], env(t0, t1) * 0.7);
  },
  aura(p: Fuel, o: PieceOptions = {}): void {
    const { w = 'A', t0 = 0.1, t1 = N, W = 1.15, h = 1.3, n = 28, size = 12, b = 1, a = 1 } = o,
      [x, y, H] = foot(w),
      e = env(t0, t1, 0.25, 0.3) * a;
    flames(S, x, y, H * W, H * h, n, size, e, sd, p, b);
    light(S, x, y - H / 2, 130, LC[p], e);
  },
  rings(p: Material, o: PieceOptions = {}): void {
    const {
        w = 'A',
        n = 3,
        t0 = 0.2,
        gap = 0.18,
        len = 0.5,
        R0 = 12,
        R1 = 90,
        sq = 0.9,
        dy = 0,
      } = o,
      [x, y] = pos(w);
    for (let i = 0; i < n; i++) {
      const a = (t - t0 - i * gap) / len;
      if (a > 0 && a < 1) {
        push('ring', 0, [
          x,
          y + dy,
          mix(R0, R1, out(a)),
          sq,
          R1 > R0 ? 1 - a : Math.sin(Math.PI * a),
          p,
        ]);
        light(S, x, y, 90, LC[p], (1 - a) * 0.7);
      }
    }
  },
  // ondas que viajan de A a D
  waves(p: Material, o: PieceOptions = {}): void {
    const {
        n = 5,
        t0 = 0.2,
        gap = 0.13,
        len = 0.5,
        r0 = 8,
        r1 = 42,
        sq = 1,
        w = 'M',
        to = 'D',
        wob = 0,
        k,
      } = o,
      [x0, y0] = pos(w),
      [x1, y1] = pos(to);
    for (let i = 0; i < n; i++) {
      const a = (t - t0 - i * gap) / len;
      if (a > 0 && a < 1) {
        const x = mix(x0, x1, a),
          y = mix(y0, y1, a) + Math.sin(a * 9 + i * 3) * wob;
        k
          ? push('gl', 0, [k, x, y, mix(r0, r1, a), a * 3 * z, p, 1])
          : push('ring', 0, [x, y, mix(r0, r1, a), sq, 0.35 + 0.65 * (1 - a), p]);
      }
    }
    light(S, x1, y1, 100, LC[p], env(t0 + len, t0 + len + n * gap) * 0.8);
  },
  beam(
    p: Material,
    t0: number,
    t1: number,
    o: Omit<PieceOptions, 'w' | 'k'> & { w?: number; k?: Material } = {},
  ): void {
    const { w = 12, amp = 2, f = 20, wave = 7, over = 0, from = 'M', tw = 0, k, jag = 0 } = o,
      e = env(t0, t1, 0.1, 0.15);
    if (e <= 0) return;
    const [x0, y0] = pos(from),
      [X, Y] = pos('D'),
      x1 = X + z * over,
      y1 = Y + ((Y - y0) / Math.max(1, Math.abs(X - x0))) * over,
      u1 = out(span(t, t0, t0 + 0.14));
    for (let m = 0; m <= (tw ? 1 : 0); m++) {
      const P: Point[] = [];
      for (let i = 0; i <= 26; i++) {
        const u = (i / 26) * u1,
          v =
            (tw
              ? tw * Math.sin(u * wave * 1.6 - t * f + m * Math.PI)
              : Math.sin(u * wave * 3 - t * f) * amp) +
            (jag ? (rnd(i + Math.floor(t * 24) * 9 + m) - 0.5) * jag : 0);
        P.push([mix(x0, x1, u), mix(y0, y1, u) + v * Math.min(1, u * 5)]);
      }
      push('ln', 0, [P, w * e * (0.9 + 0.12 * Math.sin(t * 50)), tw && m && k ? k : p, 1]);
    }
    light(S, x0, y0, 90, LC[p], e);
    light(S, mix(x0, x1, u1), mix(y0, y1, u1), 150, LC[p], e);
    if (u1 >= 1) {
      for (let i = 0; i < 9; i++) {
        const a = (t * 3 + i / 9) % 1,
          q = rnd(i + Math.floor(t * 3 + i / 9)) * TAU;
        F(S, X + Math.cos(q) * a * 40, Y + Math.sin(q) * a * 34, 9 * (1 - a) * e, a, p);
      }
      hurt(S, t0 + 0.12, t1 + 0.1, 8);
    }
  },
  bolt(
    t0: number,
    o: Omit<PieceOptions, 'w' | 'from'> & { w?: number; from?: Target | 'sky' } = {},
  ): void {
    const { len = 0.24, w = 5, from = 'sky', x = 0, p, amp = 40, n = 8, to = 'D', ring = 1 } = o,
      a = (t - t0) / len;
    if (a < 0 || a > 1) return;
    const [X, Y] = to === 'D' ? [D.x, D.foot - 14] : pos(to),
      [x0, y0] = from === 'sky' ? [X + x, -8] : pos(from),
      q = sd + t0 * 90 + Math.floor(a * 3) * 9,
      P = boltPts(q, x0, y0, X, Y, n, amp);
    p ? push('ln', 0, [P, w * (1 - a * 0.7), p, 1]) : push('bolt', 0, [P, w * (1 - a * 0.7)]);
    for (const b of [2, 4])
      if (P[b]) {
        const Q = boltPts(q + b, ...P[b], P[b][0] + (b === 2 ? 1 : -1) * 36, P[b][1] + 28, 4, 15);
        p ? push('ln', 0, [Q, w * 0.35 * (1 - a), p, 1]) : push('bolt', 0, [Q, w * 0.38 * (1 - a)]);
      }
    if (ring)
      push('ring', 0, [X, to === 'D' ? D.foot - 6 : Y, 16 + 54 * out(a), 0.28, 1 - a, p || 'elec']);
    light(S, X, Y - 40, 170, LC[p || 'elec'], 1 - a);
    S.shake = Math.max(S.shake, 3 * (1 - a));
  },
  // chisporroteo alrededor de w
  crackle(t0: number, t1: number, o: PieceOptions & { p?: Material } = {}): void {
    const { w = 'D', n = 4, R = 44, p, s = 1.7 } = o,
      e = env(t0, t1),
      [x, y] = pos(w);
    if (e <= 0) return;
    for (let i = 0; i < n; i++) {
      const q = Math.floor(t * 16) * 5 + i + sd,
        X = x + (rnd(q) - 0.5) * R * 2,
        Y = y + (rnd(q + 1) - 0.5) * R * 1.9;
      if (rnd(q + 2) < e) {
        const P = boltPts(q, X, Y, X + (rnd(q + 3) - 0.5) * 52, Y + (rnd(q + 4) - 0.5) * 46, 4, 14);
        p ? push('ln', 0, [P, s, p, 1]) : push('bolt', 0, [P, s]);
      }
    }
    light(S, x, y, 90, LC[p || 'elec'], e * 0.5);
  },
  // cortes: ángulo q, largo L, curva c
  cuts(p: Material, o: Omit<PieceOptions, 'w'> & { w?: number; at?: Target } = {}): void {
    const {
        n = 1,
        t0 = 0.5,
        gap = 0.09,
        q = 0.9,
        dq = 0,
        L = 58,
        w = 13,
        sep = 22,
        len = 0.32,
        c = 14,
        at: W = 'D',
      } = o,
      [x, y] = pos(W);
    for (let i = 0; i < n; i++) {
      const a = (t - t0 - i * gap) / len;
      if (a <= 0 || a >= 1) continue;
      const Q = q + (i % 2 ? dq : 0),
        to = out(cl(a * 2.6)),
        fr = cl((a - 0.4) / 0.6),
        X = x + (dq ? 0 : (i - (n - 1) / 2) * sep),
        P: Point[] = [];
      for (let j = 0; j <= 12; j++) {
        const u = mix(fr, to, j / 12) - 0.5,
          b = Math.cos(u * Math.PI) * c,
          l = u * 2 * L;
        P.push([
          X + z * (Math.cos(Q) * l - Math.sin(Q) * b),
          y + Math.sin(Q) * l + Math.cos(Q) * b,
        ]);
      }
      for (let j = 0; j < 12; j++)
        push('ln', 0, [[P[j], P[j + 1]], w * 0.62 * Math.sin(((j + 0.7) / 12.6) * Math.PI), p, 1]);
    }
    light(S, x, y, 110, LC[p], env(t0, t0 + n * gap + len, 0.05, 0.2));
  },
  // una figura grande que golpea a D llegando desde el ángulo q
  strike(k: Figure, p: Material, t0: number, t1: number, o: PieceOptions = {}): void {
    const {
        r = 24,
        q = z > 0 ? Math.PI : 0,
        dist = 110,
        hold = 0.16,
        rot = 0,
        tail = 1,
        face = 0,
        fl = z,
        dx = 0,
        dy = 0,
      } = o,
      u = inn(span(t, t0, t1)),
      off = span(t, t1 + hold, t1 + hold + 0.16);
    if (t < t0 || off >= 1) return;
    const X = D.x + dx,
      Y = D.y + dy,
      x = X + Math.cos(q) * dist * (1 - u),
      y = Y + Math.sin(q) * dist * (1 - u);
    if (tail)
      for (let j = 1; j < 7; j++) {
        const v = Math.max(0, u - j * 0.09);
        if (off <= 0 && u < 1)
          F(
            S,
            X + Math.cos(q) * dist * (1 - v),
            Y + Math.sin(q) * dist * (1 - v),
            r * (0.75 - j * 0.09),
            0.1 + j * 0.12,
            p,
          );
      }
    push('gl', 0, [
      k,
      x,
      y,
      r * (1 + 0.2 * Math.sin(Math.PI * span(t, t1, t1 + hold))),
      rot + face,
      p,
      1 - off,
      fl,
    ]);
    light(S, x, y, 90, LC[p], 1 - off);
  },
  jaws(p: Material, t0: number, t1: number, o: PieceOptions = {}): void {
    const { r = 42, again = 0, w = 'D' } = o,
      [x, y] = pos(w),
      sh = span(t, t0, t0 + 0.12),
      c = inn(span(t, t1 - 0.13, t1)),
      off = span(t, t1 + 0.3, t1 + 0.45),
      op = 1 - c + (again ? 0.4 * Math.sin(Math.PI * span(t, t1 + 0.08, t1 + 0.26)) : 0);
    if (sh <= 0 || off >= 1) return;
    for (const v of [-1, 1]) {
      const Y = y + v * (6 + op * r);
      push('ln', 0, [
        [
          [x - r, Y + v * r * 0.2],
          [x - r * 0.5, Y + v * r * 0.32],
          [x + r * 0.5, Y + v * r * 0.32],
          [x + r, Y + v * r * 0.2],
        ],
        r * 0.16 * sh,
        p,
        1 - off,
      ]);
      for (let i = 0; i < 5; i++)
        push('gl', 0, [
          'colmillo',
          x + (i - 2) * r * 0.43,
          Y - v * r * 0.04,
          r * (i % 4 ? 0.32 : 0.42) * sh,
          v > 0 ? Math.PI : 0,
          p,
          1 - off,
          1,
        ]);
    }
    light(S, x, y, 100, LC[p], sh * (1 - off));
  },
  // brotan del suelo bajo D
  spikes(k: Figure, p: Material, o: PieceOptions = {}): void {
    const { w = 'D', n = 7, t0 = 0.4, gap = 0.03, W = 110, h = 34, len = 0.7, q = 0, b = 0.4 } = o,
      [x, y] = foot(w);
    for (let i = 0; i < n; i++) {
      const T = t0 + i * gap,
        u = out(span(t, T, T + 0.1)) * (1 - span(t, T + len - 0.16, T + len));
      if (u <= 0) continue;
      const v = n > 1 ? i / (n - 1) - 0.5 : 0,
        H = h * (1 - Math.abs(v) * 0.8) * (0.8 + 0.4 * rnd(i + sd));
      push('gl', rnd(i + 5) < Number(b), [
        k,
        x + v * W,
        y + 4 - H * u * 0.75,
        H * u,
        q + v * 0.7,
        p,
        1,
      ]);
      if (t < T + 0.2) push('puff', 0, [x + v * W, y, 8 * u, 1 - span(t, T, T + 0.2), 'arena']);
    }
    light(S, x, y, 100, LC[p], env(t0, t0 + len));
  },
  cracks(p: Material, t0: number, t1: number, o: PieceOptions = {}): void {
    const { w = 'D', n = 6, L = 90 } = o,
      [x, y] = foot(w),
      u = out(span(t, t0, t0 + 0.2)),
      e = 1 - span(t, t1 - 0.25, t1);
    if (u <= 0 || e <= 0) return;
    for (let i = 0; i < n; i++) {
      const q = (i / n) * TAU + 0.3,
        P = boltPts(
          sd + i * 9,
          x,
          y - 4,
          x + Math.cos(q) * L * u,
          y - 4 + Math.sin(q) * L * 0.3 * u,
          5,
          12,
        );
      push('ln', 1, [P, 2.6 * e, p, e]);
    }
  },
  tornado(p: Fuel, o: PieceOptions = {}): void {
    const {
        w = 'D',
        t0 = 0.4,
        t1 = N - 0.2,
        R0 = 20,
        R1 = 62,
        h = 1.2,
        turns = 3,
        n = 64,
        r = 7,
        k,
        spd = 13,
        spin = 6,
      } = o,
      [x, y, H] = foot(w),
      up = out(span(t, t0, t0 + 0.3)),
      e = 1 - span(t, t1 - 0.3, t1);
    if (up <= 0 || e <= 0) return;
    for (let j = 0; j < n; j++) {
      const v = j / (n - 1),
        a = v * TAU * turns - z * t * spd,
        Z = Math.sin(a),
        R = mix(R0, R1, v);
      if (v > up) break;
      const X = x + Math.cos(a) * R,
        Y = y - 5 - v * H * h * up + Z * R * 0.26;
      k && j % 3 === 0
        ? push('gl', Z < 0, [k, X, Y, r * e * 1.2, t * spin + j, p as Material, 1])
        : F(S, X, Y, r * e * (k ? 0.45 : 1) * (1 + Z * 0.25), 0.15 + 0.3 * v, p, Z < 0 ? 1 : 0);
    }
    light(S, x, y - H / 2, 130, LC[p], up * e);
    if (w === 'D') {
      S.d.x += Math.sin(t * 40) * 3 * up * e;
      S.d.hit = Math.floor(t * 10) % 2 ? 0.35 * e : 0;
    }
  },
  // orbes que vuelven de D a A
  drain(p: Fuel, o: PieceOptions = {}): void {
    const { n = 12, t0 = 0.6, t1 = 1.3, r = 8, arc = 50, k, from = 'D', to = 'A' } = o,
      [x0, y0] = pos(from),
      [x1, y1] = pos(to);
    for (let i = 0; i < n; i++) {
      const u = (t - mix(t0, t1, i / n)) / 0.5;
      if (u <= 0 || u >= 1) continue;
      const v = soft(u),
        x = mix(x0, x1, v),
        y = mix(y0, y1, v) - Math.sin(v * Math.PI) * arc * ((i % 3) - 1);
      k
        ? push('gl', 0, [k, x, y, r, t * 6 + i, p as Material, 1])
        : [0, 0.04, 0.08].forEach(
            (d, j) =>
              u > d &&
              F(
                S,
                mix(x0, x1, soft(u - d)),
                mix(y0, y1, soft(u - d)) - Math.sin(soft(u - d) * Math.PI) * arc * ((i % 3) - 1),
                r * (1 - j * 0.28),
                0.05 + j * 0.2,
                p,
              ),
          );
    }
    light(S, x1, y1, 100, LC[p], env(t0 + 0.5, t1 + 0.6));
  },
  heal(t0: number, t1: number, w: Target = 'A', p: Material = 'cura'): void {
    PIECES.rise('mas', p, { w, t0, t1, n: 9, r: 7, h: 90 });
    PIECES.tint(w, p, 0.35, t0, t1, 3);
  },
  // icono grande sobre w
  icon(k: Figure, p: Material, t0: number, t1: number, o: PieceOptions = {}): void {
    const { w = 'D', r = 20, dx = 0, dy = 0, mode = 'pop', spin = 0, q = 0, fl = 1 } = o,
      [x, high] = pos(w),
      e = env(t0, t1, 0.1, 0.15);
    if (e <= 0) return;
    const y = high + lower(high, grown(r, mode === 'beat') - dy);
    const b = 1 + 0.35 * Math.sin(Math.PI * span(t, t0, t0 + 0.2)),
      f = mode === 'float' ? -22 * span(t, t0, t1) : mode === 'shake' ? 0 : Math.sin(t * 7) * 2;
    push('gl', 0, [
      k,
      x + dx + (mode === 'shake' ? Math.sin(t * 46) * 3 : 0),
      y + dy + f,
      r * e * b * (mode === 'beat' ? 1 + 0.14 * Math.sin(t * 16) : 1),
      q + t * spin,
      p,
      1,
      fl,
    ]);
    light(S, x + dx, y + dy, r * 4, LC[p], e * 0.8);
  },
  // muro delante de w
  wall(p: Material, t0: number, t1: number, o: PieceOptions = {}): void {
    const { w = 'A', rows = 3, d = 58, k = 'hexa', r = 17, h = 1 } = o,
      [x, high] = pos(w),
      y = high + lower(high, r * (3 * h + 1.3) + 7),
      u = span(t, t0, t0 + 0.35),
      off = span(t, t1 - 0.25, t1),
      Z = w === 'A' ? z : -z;
    if (u <= 0 || off >= 1) return;
    for (let i = 0; i < rows; i++)
      for (let j = -2; j <= 2; j++) {
        const v = cl(u * 2.2 - (j + 2) * 0.2 - i * 0.15);
        if (v <= 0) continue;
        const sh = Math.sin(t * 7 - j * 0.8 - i) > 0.82;
        push('gl', 0, [
          k,
          x + Z * (d + (i - (rows - 1) / 2) * r * 1.35 * 0.8),
          y + j * r * 1.5 * h + (i % 2 ? r * 0.75 : 0) - (i - 1) * 7 * Z,
          r * v * (1 + off * 0.3),
          0,
          p,
          (sh ? 0.95 : 0.5) * (1 - off),
          1,
        ]);
      }
    light(S, x + Z * d, y, 120, LC[p], u * (1 - off));
  },
  // jaula o anillo de figuras que se cierra sobre w
  clouds(p: Material, o: PieceOptions = {}): void {
    const { w = 'D', n = 12, t0 = 0.3, t1 = N, W = 120, H = 70, r = 16, from, spr = 1 } = o,
      [x, y] = pos(w),
      [x0, y0] = from ? pos(from) : [x, y];
    for (let i = 0; i < n; i++) {
      const T = t0 + i * 0.035,
        u = out(span(t, T, T + 0.45)),
        e = 1 - span(t, t1 - 0.4, t1);
      if (u <= 0 || e <= 0) continue;
      const X = x + (rnd(i + sd) - 0.5) * W * spr,
        Y = y + (rnd(i + sd + 9) - 0.5) * H;
      push('puff', i % 3 === 0, [
        mix(x0, X, u) + Math.sin(t * 2 + i) * 4,
        mix(y0, Y, u),
        r * (0.6 + 0.6 * rnd(i + 5)) * u,
        e * 0.95,
        p,
      ]);
    }
  },
  winds(
    p: Material,
    o: Omit<PieceOptions, 'w'> & { y0?: number; y1?: number; w?: number } = {},
  ): void {
    const {
        n = 6,
        t0 = 0.2,
        t1 = 1.3,
        w = 3,
        amp = 8,
        len = 0.5,
        y0 = 20,
        y1 = S.h - 13,
        back = 0,
      } = o,
      Z = back ? -z : z;
    for (let i = 0; i < n; i++) {
      const T = mix(t0, Math.max(t0, t1 - len), rnd(i + sd)),
        a = span(t, T, T + len * 0.7),
        b = span(t, T + len * 0.5, T + len * 1.2);
      if (a <= 0 || b >= 1) continue;
      const Y = mix(y0, y1, (i + 0.5) / n),
        P: Point[] = [];
      for (let k = 0; k <= 18; k++) {
        const v = mix(b, a, k / 18);
        P.push([(Z > 0 ? -20 : S.w + 20) + Z * v * (S.w + 48), Y + Math.sin(v * 11 + i * 2) * amp]);
      }
      push('ln', i % 2, [P, w * (0.7 + 0.6 * rnd(i)), p, 1]);
    }
  },
  flash: (t0: number, v = 0.5): void => {
    if (t > t0 && t < t0 + 0.14) S.flash = Math.max(S.flash, v * (1 - (t - t0) / 0.14));
  },
  /**
   * A weather or a terrain that comes with the animation, `e` of its strength: on the same place as
   * `OwnField` draws it, which takes over once the animation is over. Only what the sun, the
   * rain, the sandstorm, the snow and the misty and psychic terrains are made of
   */
  sky(weather: Scenery, e: number): void {
    const [frame, now] = [S, t];
    const sky = frameAt(() => undefined, now, SCENERY);
    weather.draw(now, e, sky);
    [S, t] = [frame, now];
    const k = Math.max(S.w / sky.w, S.h / sky.h),
      [x, y] = [(S.w - sky.w * k) / 2, (S.h - sky.h * k) / 2];
    for (const [X, Y, r, a, q] of sky.front.sun)
      push('sun', 0, [x + X * k, y + Y * k, r * k, a, q]);
    for (const b of [0, 1]) {
      const marks = b ? sky.back : sky.front;
      for (const [P, w, p, a] of marks.ln)
        push('ln', b, [P.map(([X, Y]): Point => [x + X * k, y + Y * k]), w * k, p, a]);
      for (const [f, X, Y, r, ...rest] of marks.gl)
        push('gl', b, [f, x + X * k, y + Y * k, r * k, ...rest]);
      for (const [X, Y, r, ...rest] of marks.puff)
        push('puff', b, [x + X * k, y + Y * k, r * k, ...rest]);
    }
    for (const [X, Y, r, c, a] of sky.light) light(S, x + X * k, y + Y * k, r * k, c, a);
    S.wash = sky.wash;
    S.dim = Math.max(S.dim, sky.dim);
    S.wobble = Math.max(S.wobble, sky.wobble);
  },
  fade: (w: Target, a: number, t0: number, t1: number): void => {
    bod(w).op *= mix(1, a, env(t0, t1, 0.1, 0.12));
  },
  water: (y: number, p: Material = 'agua', a = 1, amp = 5): void => {
    for (let k = 0; k < 3; k++) {
      const P: Point[] = [],
        last = Math.ceil((S.w + 12) / 20);
      for (let i = 0; i <= last; i++)
        P.push([i * 20 - 4, y + k * 26 + Math.sin(i * 0.8 + t * 7 + k * 2) * amp]);
      push('ln', k === 0, [P, 13, p, a]);
    }
  },
};

/** The pieces the animations are made of, along with the parts of `kit.ts` drawn on the same frame */
export const K = {
  ...PIECES,
  burst: (...a: Rest<typeof burst>) => burst(S, ...a),
  sparks: (...a: Rest<typeof sparks>) => sparks(S, ...a),
  F: (...a: Rest<typeof F>) => F(S, ...a),
  flames: (...a: Rest<typeof flames>) => flames(S, ...a),
  light: (...a: Rest<typeof light>) => light(S, ...a),
};

type Rest<T> = T extends (s: Frame, ...rest: infer R) => void ? R : never;

/**
 * An animation made with the pieces, as almost all of the design are. [seed] is what its chance
 * comes from: in the design, `place in its list * 137 + length of its id * 31`
 */
export function ofPieces(
  duration: number,
  seed: number,
  sounds: Cue[],
  draw: Draw,
  keepInside = false,
): OwnMove {
  return {
    duration,
    sounds,
    draw(now, s, attacker, defender, dir) {
      [S, t, A, D, z, N, sd] = [s, now, attacker, defender, dir, duration, seed];
      inside = keepInside;
      s.glow = 0.2;
      s.soft = true;
      PA = s.a;
      PD = s.d;
      // The first pass is only to know where both Pokémon end up
      draw(now, s, attacker, defender, dir);
      PA = s.a;
      PD = s.d;
      Object.assign(s, { a: newBody(), d: newBody(), dim: 0, flash: 0, shake: 0, wobble: 0 });
      Object.assign(s, { wash: null, ghost: [], light: [], front: newMarks(), back: newMarks() });
      draw(now, s, attacker, defender, dir);
    },
  };
}

/**
 * One whose icons never go out through the top of the scene: over a rival they come down as much as
 * they need, which the design does not do
 */
export const ofAbility = (duration: number, seed: number, sounds: Cue[], draw: Draw): OwnMove =>
  ofPieces(duration, seed, sounds, draw, true);

/**
 * A weather or a terrain made with the pieces that are drawn on any point of the scene: no Pokémon
 * has a part in it, so a single pass is enough
 */
export function ofScenery(sounds: Cue[], draw: (e: number, t: number, s: Frame) => void): Scenery {
  return {
    sounds,
    draw(now, e, s) {
      [S, t] = [s, now];
      draw(e, now, s);
    },
  };
}
