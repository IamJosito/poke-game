import type { MoveSound } from '../../../sound/move-sounds';
import { Figure } from './figures';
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
