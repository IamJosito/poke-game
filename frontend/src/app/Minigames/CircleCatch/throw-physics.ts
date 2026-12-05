import { FlightStyle } from './balls/ball.model';

/** Screen pixels, with `y` growing downwards */
export type Point = { x: number; y: number };

/** A position of the finger or mouse while dragging, with its time in milliseconds */
export type Sample = Point & { time: number };

/** Upward speed (px/s) under which letting go is not a throw */
export const MIN_FLICK = 350;
/** Upward speed that sends the ball exactly as far as the Pokémon */
export const IDEAL_FLICK = 1200;
/** Longest throw, as a share of the distance to the Pokémon */
const MAX_REACH = 1.8;
/** Only the end of a drag sets the speed of the throw */
const FLICK_WINDOW_MS = 100;

/** How far above its resting place the ball can be carried before letting go */
const MAX_LIFT = 70;
const MAX_SINK = 20;

/** Distance from the middle of the Pokémon within which the ball touches it */
export const HIT_RADIUS = 62;

/** Keeps the dragged ball low, so it has to be thrown instead of carried to the Pokémon */
export function clampDrag({ x, y }: Point, halfWidth: number): Point {
  return {
    x: Math.max(-halfWidth, Math.min(halfWidth, x)),
    y: Math.max(-MAX_LIFT, Math.min(MAX_SINK, y)),
  };
}

/** Speed in pixels per second when the drag ends, from its latest positions */
export function releaseVelocity(samples: Sample[]): Point {
  const last = samples.at(-1);
  const first = last && samples.find(({ time }) => last.time - time <= FLICK_WINDOW_MS);
  if (!last || !first || last.time <= first.time) {
    return { x: 0, y: 0 };
  }
  const seconds = (last.time - first.time) / 1000;
  return { x: (last.x - first.x) / seconds, y: (last.y - first.y) / seconds };
}

export function isThrow(velocity: Point): boolean {
  return -velocity.y >= MIN_FLICK;
}

/**
 * Where the ball comes down, relative to its resting place. It flies in the direction of
 * the flick, and the faster the flick the further it goes.
 *
 * @param from where the ball was let go, relative to its resting place
 * @param distance height from the resting place to the Pokémon
 */
export function landingPoint(from: Point, velocity: Point, distance: number): Point {
  const upwards = -velocity.y;
  // The square root forgives the difference between a mouse and a finger
  const reach = distance * Math.min(MAX_REACH, Math.sqrt(upwards / IDEAL_FLICK));
  return { x: from.x + (reach * velocity.x) / upwards, y: -reach };
}

/** Seconds in the air: quicker balls are easier to land on a moving Pokémon */
export function flightSeconds(duration: number): number {
  return 0.45 + duration * 0.25;
}

type Detour = Point & { scale: number; opacity: number };

type FlightPath = {
  /** Height of the arc over the straight line, in pixels */
  lift: number;
  /** How this flight strays from the arc; it has to vanish at both ends */
  detour?: (progress: number) => Partial<Detour>;
};

const wave = (progress: number, halves: number) => Math.sin(progress * Math.PI * halves);

/** Each way of flying looks different, but all of them land where the player aimed */
export const FLIGHT_PATHS: Record<FlightStyle, FlightPath> = {
  arc: { lift: 70 },
  lob: { lift: 140 },
  curve: { lift: 60, detour: (p) => ({ x: 120 * wave(p, 1) }) },
  dart: { lift: 12 },
  float: { lift: 70, detour: (p) => ({ x: 40 * wave(p, 3) }) },
  zigzag: { lift: 30, detour: (p) => ({ x: 90 * wave(p, 4) }) },
  corkscrew: {
    lift: 60,
    detour: (p) => ({ x: 70 * wave(p, 4), y: 35 * wave(p, 6), scale: 0.4 * wave(p, 4) }),
  },
  drop: { lift: 130, detour: (p) => ({ scale: 0.5 * wave(p, 1) }) },
  warp: { lift: 50, detour: (p) => ({ opacity: -(wave(p, 1) ** 2) }) },
};

/** Size of the ball once it is as far away as the Pokémon */
const FAR_SCALE = 0.75;

/** Position of the ball at a moment of its flight, with `progress` from 0 to 1 */
export function flightFrame(style: FlightStyle, from: Point, to: Point, progress: number): Detour {
  const { lift, detour } = FLIGHT_PATHS[style];
  const off = detour?.(progress) ?? {};
  return {
    x: from.x + (to.x - from.x) * progress + (off.x ?? 0),
    y: from.y + (to.y - from.y) * progress - 4 * lift * progress * (1 - progress) + (off.y ?? 0),
    scale: 1 + (FAR_SCALE - 1) * progress + (off.scale ?? 0),
    opacity: 1 + (off.opacity ?? 0),
  };
}
