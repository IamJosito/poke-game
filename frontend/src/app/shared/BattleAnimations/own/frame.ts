import type { MoveSound } from '../../../sound/move-sounds';
import { Figure } from './figures';
import { cl } from './maths';
import { Fuel, Glint, Material } from './palettes';

/**
 * The scene of the design is 512 units wide on a screen of 1024 pixels, and what it draws are dots
 * of 1.5 units
 */
export const DOT = 1.5;

/** Where a Pokémon is in the scene, in units */
export interface Fighter {
  /** Its middle */
  x: number;
  y: number;
  /** Its height */
  h: number;
  /** The ground it stands on */
  foot: number;
  /** Its mouth, where what it throws comes out */
  mx: number;
  my: number;
  /** How big it is next to the rival of the design */
  k: number;
}

export interface Place {
  /** The size of the scene, in units */
  w: number;
  h: number;
  attacker: Fighter;
  defender: Fighter;
  /** 1 when the player attacks, towards the right, and -1 when the rival does */
  dir: 1 | -1;
}

/** How a Pokémon is moved and painted from where it rests */
export interface Body {
  x: number;
  y: number;
  /** Its scale */
  s: number;
  /** Radians */
  rot: number;
  op: number;
  /** How white it blinks */
  hit: number;
  /** A colour over it, and how much */
  tint: [colour: string, amount: number] | null;
}

type Point = [x: number, y: number];

/** What there is to draw on one side of the Pokémon: behind or in front of them */
export interface Marks {
  fire: [x: number, y: number, r: number, age: number, fuel: Fuel][];
  smoke: [x: number, y: number, r: number, alpha: number, dark?: number | boolean][];
  spark: [x: number, y: number, r: number, colour: Glint][];
  bolt: [points: Point[], width: number][];
  ring: [x: number, y: number, r: number, squash: number, alpha: number, colour: Glint][];
  slash: [x: number, y: number, length: number, to: number, from: number][];
  star: [x: number, y: number, r: number, alpha: number, colour?: Material][];
  streak: [x0: number, y0: number, x1: number, y1: number, alpha: number, colour?: string][];
  dome: [x: number, y: number, r: number, alpha: number, hit: number, up: number, dir?: number][];
  orb: [x: number, y: number, r: number][];
  rock: [x: number, y: number, r: number, angle: number][];
  fist: [x: number, y: number, size: number, dir: number, alpha: number][];
  fang: [x: number, y: number, size: number, open: number, alpha: number][];
  band: [points: Point[], width: number][];
  scorch: [x: number, y: number, r: number, alpha: number][];
  /** Lines and figures of `pieces.ts` */
  ln: [points: Point[], width: number, colour: Material, alpha: number][];
  gl: [
    figure: Figure,
    x: number,
    y: number,
    r: number,
    angle: number,
    colour: Material,
    alpha: number,
    flip?: number,
  ][];
  puff: [x: number, y: number, r: number, alpha: number, colour: Material][];
  sun: [x: number, y: number, r: number, alpha: number, angle: number][];
}

/** Everything an instant of an animation shows */
export interface Frame {
  t: number;
  w: number;
  h: number;
  A: Fighter;
  D: Fighter;
  dir: 1 | -1;
  /** How dark the scene gets, from 0 to 1 */
  dim: number;
  flash: number;
  shake: number;
  wobble: number;
  /** A colour over the whole scene: `r,g,b`, how much, and how it blends */
  wash: [colour: string, amount: number, blend?: string] | null;
  /** The bodies of the attacker and the defender, and the trail the first one leaves */
  a: Body;
  d: Body;
  ghost: Partial<Body>[];
  light: [x: number, y: number, r: number, colour: string, amount: number][];
  glow: number;
  /** Many lights at once are held back */
  soft: boolean;
  front: Marks;
  back: Marks;
}

/** What an instant of an animation shows: it depends on nothing else */
export type Draw = (t: number, s: Frame, A: Fighter, D: Fighter, dir: 1 | -1) => void;

/** A sound and the second it is heard at, at x1 */
export type Cue = [at: number, sound: MoveSound];

/** An animation of the design */
export interface OwnMove {
  /** Seconds, at x1 */
  duration: number;
  sounds: Cue[];
  draw: Draw;
}

/** A weather or a terrain, which goes on for as long as it lasts */
export interface Scenery {
  /** Those of its arrival; the one it has while it stays is a loop of its own */
  sounds: Cue[];
  /** Adds an instant of it to a frame of `SCENERY`, with `e` of its strength, from 0 to 1 */
  draw: (t: number, e: number, s: Frame) => void;
}

const nobody: Fighter = { x: 0, y: 0, h: 0, foot: 0, mx: 0, my: 0, k: 1 };
/** Weathers and terrains are drawn over the whole scene of the design, wherever the Pokémon are */
export const SCENERY: Place = { w: 512, h: 238, attacker: nobody, defender: nobody, dir: 1 };

export const newBody = (): Body => ({ x: 0, y: 0, s: 1, rot: 0, op: 1, hit: 0, tint: null });

export const newMarks = (): Marks => ({
  fire: [],
  smoke: [],
  spark: [],
  bolt: [],
  ring: [],
  slash: [],
  star: [],
  streak: [],
  dome: [],
  orb: [],
  rock: [],
  fist: [],
  fang: [],
  band: [],
  scorch: [],
  ln: [],
  gl: [],
  puff: [],
  sun: [],
});

export function frameAt(draw: Draw, t: number, place: Place): Frame {
  const { w, h, attacker: A, defender: D, dir } = place;
  const s: Frame = {
    t,
    w,
    h,
    A,
    D,
    dir,
    dim: 0,
    flash: 0,
    shake: 0,
    wobble: 0,
    wash: null,
    a: newBody(),
    d: newBody(),
    ghost: [],
    light: [],
    glow: 0.36,
    soft: false,
    front: newMarks(),
    back: newMarks(),
  };
  draw(t, s, A, D, dir);
  return s;
}

/** How much of its light a frame lets through: many lights at once are held back */
export function heldLight({ soft, light, dim }: Frame): number {
  const sum = light.reduce((total, [, , , , amount]) => total + cl(amount), 0);
  return soft ? Math.min(1, 1.15 / (sum || 1)) * (0.4 + 0.6 * cl(dim / 0.4)) : 1;
}

/** An animation with another one over it, from `at` on: a move and what its blow was like */
export function withOver(under: OwnMove, over: OwnMove, at: number): OwnMove {
  return {
    duration: Math.max(under.duration, at + over.duration),
    sounds: [...under.sounds, ...over.sounds.map(([when, sound]): Cue => [at + when, sound])].sort(
      ([a], [b]) => a - b,
    ),
    draw(t, s, attacker, defender, dir) {
      if (t <= under.duration) {
        under.draw(t, s, attacker, defender, dir);
      }
      if (t < at || t > at + over.duration) {
        return;
      }
      const { w, h } = s;
      const top = frameAt(over.draw, t - at, { w, h, attacker, defender, dir });
      // Each one keeps its own light, whatever that of the other is
      const [below, above] = [heldLight(s), heldLight(top)];
      s.light = [
        ...s.light.map((it): Frame['light'][number] => [
          it[0],
          it[1],
          it[2],
          it[3],
          cl(it[4]) * below,
        ]),
        ...top.light.map((it): Frame['light'][number] => [
          it[0],
          it[1],
          it[2],
          it[3],
          cl(it[4]) * above,
        ]),
      ];
      s.soft = false;
      s.dim = Math.max(s.dim, top.dim);
      s.flash = Math.max(s.flash, top.flash);
      s.shake = Math.max(s.shake, top.shake);
      s.wobble = Math.max(s.wobble, top.wobble);
      s.wash ??= top.wash;
      s.a = joined(s.a, top.a);
      s.d = joined(s.d, top.d);
      for (const side of ['back', 'front'] as const) {
        for (const kind of Object.keys(top[side]) as (keyof Marks)[]) {
          (s[side][kind] as unknown[]).push(...top[side][kind]);
        }
      }
    },
  };
}

const joined = (below: Body, above: Body): Body => ({
  x: below.x + above.x,
  y: below.y + above.y,
  s: below.s * above.s,
  rot: below.rot + above.rot,
  op: below.op * above.op,
  hit: Math.max(below.hit, above.hit),
  tint: above.tint ?? below.tint,
});
