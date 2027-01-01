import { inject, Injectable } from '@angular/core';
import { Options, Shape } from 'canvas-confetti';
import { gsap } from 'gsap';
import { BallAnimation, BurstStyle, ImpactStyle } from './balls/ball.model';
import { Rarity, RARITY_COLORS } from '../rarity';
import { THROW_FEEDBACK, ThrowQuality } from './capture-rules';
import { Temper, wildPosition } from './temper';
import { flightFrame, flightSeconds, Point } from './throw-physics';
import { CALM_MOTION, NO_MOTION } from '../../shared/reduced-motion';
import { CONFETTI } from '../../shared/Feedback/effects-tokens';
import {
  clearSparkles,
  FLIGHT_GLOW,
  LANDED_GLOW,
  sparkleBurst,
  sparkleRing,
  sparkleTrail,
  TRAIL_STOPS,
} from './sparkle-throw';
import { pageCenter } from '../../shared/page-zoom';

/** A hit that neither shakes, flashes nor throws sparks */
const CALM_FEEDBACK = { shake: 0, flash: 0, particles: 0 };

/** Size of the ring when it is about to start again */
export const SMALLEST_RING = 0.12;

/** Speed of the particles inside a canvas, much smaller than the page they are made for */
const CANVAS_SPEED = 0.5;

/** Seconds everything stands still when the ball hits, so the hit is felt */
export const HIT_STOP = 0.06;
/** Seconds the scene shakes, and flashes, after a good throw */
const QUALITY_SHAKE = 0.12;
const QUALITY_FLASH = 0.15;

/** Seconds the ball rests on the ground before each shake */
const SHAKE_PAUSE = 0.35;
/** The third shake is the last one before the outcome, so it is awaited for longer */
const LAST_SHAKE = 3;
const LAST_SHAKE_PAUSE = 0.9;
/** Silence once the last shake is over, before the ball opens or clicks shut */
const RESULT_PAUSE = 0.4;
/** Each shake is bigger than the one before by this much of the ball's wobble */
const SHAKE_GROWTH = 0.2;
/** Seconds from the start of the long wait to the outcome, quiet but for the heartbeat */
export const TENSION_SECONDS = LAST_SHAKE_PAUSE + 0.44 + RESULT_PAUSE;

/** Seconds of the white flash when the ball clicks shut */
const SHUT_FLASH = 0.15;
/** The sparkles of a shiny Pokémon */
const SHINY_COLORS = ['#fff6b0', '#ffd54a', '#ffffff', '#b8f2ff'];

/** How far the Pokémon can move from the middle, in pixels */
const ROOM = { x: 170, y: 40 };

export type Stage = {
  /** Frame of the whole scene, which shakes on heavy hits */
  scene: HTMLElement;
  /** Waits at the bottom of the scene */
  ball: HTMLElement;
  /** Carries the Pokémon, and its ring, around the scene */
  mover: HTMLElement;
  /** The wild Pokémon */
  target: HTMLElement;
  /** Covers the scene, for flashes and darkness */
  overlay: HTMLElement;
  /** Where the particles stay; the whole page without it */
  canvas?: HTMLCanvasElement;
};

export type Ring = {
  /** Current size, from 1 to `SMALLEST_RING` */
  size: () => number;
  stop: () => void;
};

export type Motion = {
  pause: () => void;
  resume: () => void;
  stop: () => void;
};

type Impact = (timeline: gsap.core.Timeline, stage: Stage, color: string) => void;

const IMPACTS: Record<ImpactStyle, Impact> = {
  flash: (timeline, { overlay }) => {
    timeline
      .set(overlay, { background: '#ffffff' })
      .to(overlay, { opacity: 0.9, duration: 0.08 })
      .to(overlay, { opacity: 0, duration: 0.25 });
  },
  shockwave: (timeline, stage, color) => {
    const at = hitPoint(stage);
    const wave = (radius: number) =>
      `radial-gradient(circle at ${at}, transparent ${radius * 0.6}px, ${color} ${radius}px, transparent ${radius * 1.4}px)`;
    timeline.set(stage.overlay, { opacity: 1 });
    spread(timeline, stage.overlay, wave, [20, reach(stage)], 0.45);
    timeline.to(stage.overlay, { opacity: 0, duration: 0.25 }, '-=0.25');
  },
  quake: (timeline, { scene }) => {
    timeline.to(scene, { x: 10, duration: 0.05, repeat: 7, yoyo: true }).set(scene, { x: 0 });
  },
  darkness: (timeline, stage, color) => {
    const { overlay } = stage;
    const background = `radial-gradient(circle at ${hitPoint(stage)}, ${color} 0 24px, #05010f 260px)`;
    timeline
      .set(overlay, { background })
      .to(overlay, { opacity: 0.85, duration: 0.3 })
      .to(overlay, { opacity: 0, duration: 0.4 });
  },
  ripple: (timeline, stage, color) => {
    const at = hitPoint(stage);
    const rings = (shift: number) =>
      `repeating-radial-gradient(circle at ${at}, transparent ${shift}px ${shift + 18}px, ${color} ${shift + 22}px, transparent ${shift + 26}px)`;
    timeline.set(stage.overlay, { opacity: 0.7 });
    spread(timeline, stage.overlay, rings, [0, 78], 0.7);
    timeline.to(stage.overlay, { opacity: 0, duration: 0.35 }, '-=0.35');
  },
  implosion: (timeline, stage, color) => {
    const { scene, overlay } = stage;
    const at = hitPoint(stage);
    // A soft ring of energy that closes on the ball
    const vortex = (radius: number) =>
      `radial-gradient(circle at ${at}, transparent ${radius * 0.35}px, ${color} ${radius}px, transparent ${radius * 1.8 + 30}px)`;
    timeline.set(overlay, { opacity: 0 }).to(overlay, { opacity: 0.85, duration: 0.2 });
    spread(timeline, overlay, vortex, [reach(stage), 0], 0.5, '<');
    timeline
      .to(overlay, { opacity: 0, duration: 0.2 })
      .to(scene, { x: 6, duration: 0.05, repeat: 5, yoyo: true })
      .set(scene, { x: 0 });
  },
};

/** Where the ball hit, as a position of the gradients drawn on the overlay */
function hitPoint({ ball, overlay }: Stage): string {
  const { x, y } = particleOrigin(ball, overlay);
  return `${x * 100}% ${y * 100}%`;
}

/** Radius that takes a wave out of sight */
function reach({ scene }: Stage): number {
  return scene.clientWidth || 360;
}

/**
 * Grows or shrinks a circle drawn on the overlay. The overlay itself stays still: scaling it
 * would show its corners as a coloured box moving over the scene.
 */
export function spread(
  timeline: gsap.core.Timeline,
  overlay: HTMLElement,
  background: (radius: number) => string,
  [from, to]: [number, number],
  duration: number,
  position?: gsap.Position,
): void {
  const state = { radius: from };
  const draw = () => gsap.set(overlay, { background: background(state.radius) });
  timeline
    .call(draw)
    .to(state, { radius: to, duration, ease: 'power1.in', onUpdate: draw }, position);
}

/** Left and right edges of the game, as fractions of the width, like the origins of confetti */
type Sides = [left: number, right: number];

/** Particle bursts around the ball; `origin` is in screen fractions, as confetti wants it */
export const BURSTS: Record<BurstStyle, (origin: Point, sides?: Sides) => Options[]> = {
  fountain: (origin) => [{ origin, particleCount: 80, spread: 60, startVelocity: 35 }],
  ring: (origin) => [{ origin, particleCount: 90, spread: 360, startVelocity: 22, gravity: 0.3 }],
  rain: ({ x }) => [
    { origin: { x, y: 0 }, particleCount: 90, spread: 140, startVelocity: 15, angle: 270 },
  ],
  sides: ({ y }, [left, right] = [0, 1]) => [
    { origin: { x: left, y }, particleCount: 50, angle: 55, spread: 55, startVelocity: 45 },
    { origin: { x: right, y }, particleCount: 50, angle: 125, spread: 55, startVelocity: 45 },
  ],
  spiral: (origin) =>
    [18, 90, 162, 234, 306].map((angle) => ({
      origin,
      angle,
      particleCount: 18,
      spread: 25,
      startVelocity: 28,
      drift: angle < 180 ? 1 : -1,
      gravity: 0.5,
    })),
  stars: (origin) => [
    { origin, particleCount: 35, spread: 360, startVelocity: 30, gravity: 0, ticks: 70 },
    { origin, particleCount: 20, spread: 360, startVelocity: 14, gravity: 0, ticks: 110 },
  ],
};

/** The moves of the capture minigame, with those of each ball. Browser only. */
@Injectable({ providedIn: 'root' })
export class CaptureAnimator {
  private readonly confetti = inject(CONFETTI);
  private readonly noMotion = inject(NO_MOTION);
  private readonly calmMotion = inject(CALM_MOTION);
  private readonly shapes = new Map<string, Shape>();

  /** The ring closes again and again until it is stopped. It is the game, so it always moves */
  startRing(element: Element, seconds: number): Ring {
    const state = { size: 1 };
    const apply = () => gsap.set(element, { scale: state.size });
    apply();
    const tween = gsap.to(state, {
      size: SMALLEST_RING,
      duration: seconds,
      ease: 'none',
      repeat: -1,
      onUpdate: apply,
    });
    return { size: () => state.size, stop: () => void tween.kill() };
  }

  /** The wild Pokémon moves around until it is paused. It is the game, so it always moves */
  startMovement(scene: Element, mover: HTMLElement, temper: Temper, baseSpeed: number): Motion {
    const clock = { seconds: 0 };
    const apply = () => {
      const { x, y } = wildPosition(temper, baseSpeed, clock.seconds);
      // Never past the sides of the scene
      const free = Math.max(0, (scene.clientWidth - mover.offsetWidth) / 2);
      gsap.set(mover, { x: x * Math.min(ROOM.x, free), y: y * ROOM.y });
    };
    const tween = gsap.to(clock, { seconds: 3600, duration: 3600, ease: 'none', onUpdate: apply });
    return {
      pause: () => void tween.pause(),
      resume: () => void tween.resume(),
      stop: () => void tween.kill(),
    };
  }

  /** Vector from the middle of one element to the middle of another, in the pixels of the page */
  offset(from: Element, to: Element): Point {
    const start = pageCenter(from);
    const end = pageCenter(to);
    return { x: end.x - start.x, y: end.y - start.y };
  }

  /** The ball follows the finger */
  drag(ball: Element, { x, y }: Point): void {
    gsap.set(ball, { x, y, scale: 1.15 });
  }

  /** A drag too soft to be a throw: the ball springs back */
  async snapBack(ball: Element): Promise<void> {
    const back = { x: 0, y: 0, scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.5)' };
    await this.play(gsap.timeline().to(ball, back));
  }

  /** The ball flies from where it was let go to where the player aimed */
  async fly(stage: Stage, animation: BallAnimation, from: Point, to: Point): Promise<void> {
    const { ball } = stage;
    const flight = { progress: 0 };
    const spin = Math.sign(to.x - from.x) || 1;
    let frames = 0;
    // The Sparkle leaves its own trail, which stays out with calm motion as every other one
    const sparkles = animation.sparkle && !this.calmMotion();
    const trail: HTMLElement[] = [];
    let stop = 0;
    if (sparkles) {
      clearSparkles(stage.scene);
      gsap.set(ball, { filter: FLIGHT_GLOW });
    }
    const timeline = gsap.timeline().to(flight, {
      progress: 1,
      duration: flightSeconds(animation.duration),
      ease: 'none',
      onUpdate: () => {
        const frame = flightFrame(animation.flight, from, to, flight.progress);
        gsap.set(ball, { ...frame, rotation: spin * 360 * animation.spins * flight.progress });
        if (animation.trail && ++frames % 4 === 0) {
          this.trail(stage, animation);
        }
        while (sparkles && stop < TRAIL_STOPS.length && flight.progress >= TRAIL_STOPS[stop]) {
          trail.push(...sparkleTrail({ before: stage.overlay }, ball, stop++));
        }
      },
    });
    await this.play(timeline);
    // The last frame, also when the motion was skipped
    gsap.set(ball, flightFrame(animation.flight, from, to, 1));
    if (trail.length) {
      this.fadeAway(trail, 0.4);
    }
  }

  /**
   * The moment the ball hits: a short freeze, and then the better the throw, the stronger the
   * scene shakes and flashes and the more sparks fly. With calm motion only the freeze is left.
   */
  async impact(
    stage: Stage,
    animation: BallAnimation,
    quality: ThrowQuality['name'],
  ): Promise<void> {
    const { scene, overlay, ball, canvas } = stage;
    const calm = this.calmMotion();
    const { shake, flash, particles } = calm ? CALM_FEEDBACK : THROW_FEEDBACK[quality];
    const timeline = gsap.timeline().to({}, { duration: HIT_STOP });
    // The burst of the Sparkle takes the place of the sparks, however good the throw was
    if (animation.sparkle && !calm) {
      let burst: HTMLElement[] = [];
      timeline
        .call(() => {
          burst = sparkleBurst({ before: overlay }, stage.target);
          gsap.from(burst, { scale: 0.4, opacity: 0, duration: 0.2, ease: 'back.out' });
        })
        .to({}, { duration: 0.35 })
        .call(() => this.fadeAway(burst, 0.3));
    } else if (particles) {
      timeline.call(() =>
        this.fire(
          {
            ...this.look(animation),
            origin: particleOrigin(ball, canvas),
            particleCount: particles,
            spread: 360,
            startVelocity: 18,
            gravity: 0.6,
            ticks: 60,
          },
          canvas,
        ),
      );
    }
    if (flash) {
      timeline
        .set(overlay, { background: '#ffffff' })
        .to(overlay, { opacity: flash, duration: QUALITY_FLASH / 3 })
        .to(overlay, { opacity: 0, duration: (QUALITY_FLASH * 2) / 3 });
    }
    if (shake) {
      const swings = 4;
      timeline
        .to(
          scene,
          { x: shake, duration: QUALITY_SHAKE / swings, repeat: swings - 1, yoyo: true },
          flash ? '<' : '>',
        )
        .set(scene, { x: 0 });
    }
    await this.play(timeline);
  }

  /** The ball takes the Pokémon in and falls to the ground */
  async absorb(stage: Stage, animation: BallAnimation, landing: Point): Promise<void> {
    const { ball, target } = stage;
    const timeline = gsap.timeline();
    IMPACTS[animation.impact](timeline, stage, animation.colors[0]);
    timeline
      .to(target, { scale: 0, opacity: 0, y: 30, duration: 0.35, ease: 'power2.in' })
      .to(ball, { y: landing.y + 90, rotation: 0, duration: 0.55, ease: 'bounce.out' });
    if (animation.sparkle && !this.calmMotion()) {
      timeline.call(() => {
        gsap.set(ball, { filter: LANDED_GLOW });
        const ring = sparkleRing({ before: stage.overlay }, ball);
        gsap.from(ring, { scale: 0.4, opacity: 0, duration: 0.25 });
        this.fadeAway(ring, 0.5, 0.6);
      });
    }
    await this.play(timeline);
  }

  /** The ball misses: it keeps going down, bounces and rolls away */
  async miss({ ball }: Stage, landing: Point): Promise<void> {
    const timeline = gsap
      .timeline()
      .to(ball, { y: landing.y + 130, duration: 0.7, ease: 'bounce.out' })
      .to(ball, { x: landing.x * 1.25, rotation: '+=240', duration: 0.7, ease: 'none' }, 0)
      .to(ball, { opacity: 0, duration: 0.2 });
    await this.play(timeline);
  }

  /**
   * The ball wobbles on the ground, a little more each time, calling `onShake` as each
   * wobble starts. Before the last one the scene darkens and waits for longer, calling
   * `onTension` as that wait starts, and after it everything stays still for a moment.
   */
  async shake(
    { ball, overlay }: Stage,
    { wobble }: BallAnimation,
    times: number,
    onShake: () => void = () => undefined,
    onTension: () => void = () => undefined,
  ): Promise<void> {
    const timeline = gsap.timeline();
    for (let shake = 0; shake < times; shake++) {
      const angle = wobble * (1 + SHAKE_GROWTH * shake);
      if (shake === LAST_SHAKE - 1) {
        timeline
          .call(onTension)
          .set(overlay, { background: 'radial-gradient(circle, transparent 30%, #05010f 90%)' })
          .to(overlay, { opacity: 0.35, duration: LAST_SHAKE_PAUSE, ease: 'power1.in' })
          .call(onShake);
      } else {
        timeline.call(onShake, undefined, `+=${SHAKE_PAUSE}`);
      }
      timeline
        .to(ball, { rotation: -angle, duration: 0.12 })
        .to(ball, { rotation: angle, duration: 0.2 })
        .to(ball, { rotation: 0, duration: 0.12 });
    }
    if (times >= LAST_SHAKE) {
      timeline.to(overlay, { opacity: 0, duration: RESULT_PAUSE });
    }
    await this.play(timeline);
  }

  /** The ball clicks shut with a flash and bursts into its own particles */
  async celebrate(stage: Stage, animation: BallAnimation): Promise<void> {
    const { ball, overlay } = stage;
    const timeline = gsap
      .timeline()
      .call(() => this.burst(stage, animation))
      .set(overlay, { background: '#ffffff' })
      .to(overlay, { opacity: 0.7, duration: SHUT_FLASH / 3 })
      .to(overlay, { opacity: 0, duration: (SHUT_FLASH * 2) / 3 })
      .to(ball, { scale: 1.35, duration: 0.15, yoyo: true, repeat: 1 }, '<');
    await this.play(timeline);
  }

  /** A shiny Pokémon glows and sparkles as it shows up */
  async sparkle(stage: Stage): Promise<void> {
    const { target, canvas } = stage;
    if (!this.calmMotion()) {
      for (const burst of BURSTS.stars(particleOrigin(target, canvas))) {
        this.fire({ ...burst, colors: SHINY_COLORS, shapes: ['star'], zIndex: 2000 }, canvas);
      }
    }
    const glow = 'brightness(1.4) drop-shadow(0 0 12px #fff6b0)';
    const timeline = gsap
      .timeline()
      .to(target, { filter: glow, duration: 0.25, yoyo: true, repeat: 3 })
      .set(target, { clearProps: 'filter' });
    await this.play(timeline);
  }

  /** The ball opens and the Pokémon comes out again */
  async breakOut({ ball, target }: Stage): Promise<void> {
    const timeline = gsap
      .timeline()
      .to(ball, { scale: 1.8, opacity: 0, duration: 0.25 })
      .to(target, { scale: 1, opacity: 1, y: 0, duration: 0.4, ease: 'back.out' }, '<');
    await this.play(timeline);
  }

  /** Drops the particles of a canvas that is going away */
  clear(canvas: HTMLCanvasElement): void {
    this.confetti.clear(canvas);
  }

  /** Back to where the layout puts it */
  rest(element: Element): void {
    gsap.set(element, { clearProps: 'transform,translate,rotate,scale,opacity,filter' });
  }

  /** Puts the scene, the ball and the Pokémon back where they were before the throw */
  reset({ scene, ball, target, overlay }: Stage): void {
    clearSparkles(scene);
    this.rest(ball);
    this.rest(scene);
    this.rest(target);
    gsap.set(overlay, { clearProps: 'transform,translate,rotate,scale,background,opacity' });
  }

  /** Fades out what the Sparkle drew and takes it off the scene */
  private fadeAway(elements: HTMLElement[], duration: number, delay = 0): void {
    const remove = () => elements.forEach((element) => element.remove());
    if (this.noMotion()) {
      remove();
      return;
    }
    gsap.to(elements, { opacity: 0, duration, delay, onComplete: remove });
  }

  private async play(timeline: gsap.core.Timeline): Promise<void> {
    const finished = new Promise<void>((resolve) => {
      timeline.eventCallback('onComplete', () => resolve());
    });
    // Without motion the move jumps to its end: the outcome is still shown
    if (this.noMotion() || !timeline.duration()) {
      timeline.progress(1);
    } else {
      await finished;
    }
  }

  /** The particles of the ball */
  private burst({ scene, ball, canvas }: Stage, animation: BallAnimation): void {
    if (this.calmMotion()) {
      return;
    }
    // A canvas is the whole game; over the page, the game is only where the scene is
    const sides = canvas ? undefined : sidesOf(scene);
    for (const burst of BURSTS[animation.burst](particleOrigin(ball, canvas), sides)) {
      this.fire({ ...burst, ...this.look(animation) }, canvas);
    }
  }

  private trail({ ball, canvas }: Stage, animation: BallAnimation): void {
    // A canvas no longer on the page, as in a demo replaced halfway, gets nothing
    if (this.calmMotion() || (canvas && !canvas.isConnected)) {
      return;
    }
    this.fire(
      {
        ...this.look(animation),
        origin: particleOrigin(ball, canvas),
        particleCount: 3,
        spread: 360,
        startVelocity: 6,
        gravity: 0.4,
        ticks: 35,
      },
      canvas,
    );
  }

  private fire(options: Options, canvas?: HTMLCanvasElement): void {
    if (canvas) {
      const startVelocity = (options.startVelocity ?? 45) * CANVAS_SPEED;
      this.confetti.fire({ ...options, startVelocity }, canvas);
    } else {
      this.confetti.fire(options);
    }
  }

  /** Colours and shape of the particles of a ball */
  private look({ colors, particle }: BallAnimation): Options {
    if (typeof particle === 'string') {
      return { colors, shapes: [particle], zIndex: 2000 };
    }
    const key = `${particle.text}${colors[0]}`;
    let shape = this.shapes.get(key);
    if (!shape) {
      shape = this.confetti.textShape(particle.text, colors[0]);
      this.shapes.set(key, shape);
    }
    return { colors, shapes: [shape], scalar: 2, zIndex: 2000 };
  }
}

function center(element: Element): Point {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}

function sidesOf(element: Element): Sides {
  const { left, right } = element.getBoundingClientRect();
  const width = window.innerWidth || 1;
  return [left / width, right / width];
}

/** The middle of an element as fractions of the canvas, or of the screen without one */
function particleOrigin(element: Element, canvas?: Element): Point {
  const { x, y } = center(element);
  const { left, top, width, height } = canvas?.getBoundingClientRect() ?? {
    left: 0,
    top: 0,
    width: window.innerWidth,
    height: window.innerHeight,
  };
  return { x: (x - left) / (width || 1), y: (y - top) / (height || 1) };
}
