/**
 * The weather, the terrain and the rooms of a battle, which stay on the scene for as long as they last: what
 * is behind the Pokémon on a canvas and what is in front of them on another one. These layers are
 * put before those of the animations of the moves, so each move is seen over them.
 */
import { gsap } from 'gsap';
import {
  FIELD_SOUNDS,
  FieldLoop,
  FieldSound,
  SceneryId,
  SeenRoomId,
} from '../../../sound/field-sounds';
import type { MoveSound } from '../../../sound/move-sounds';
import { DOT, Frame, frameAt, Marks, SCENERY } from './frame';
import { cl, span } from './maths';
import { DOT_PIXELS, GLOW_UNITS, PHONE_WIDTH, PICTURES } from './own-scene';
import { paintPixels } from './pixels';
import { SCENERIES } from './scenery';

/** Seconds it takes to come and to leave, at x1 */
const COMING = 0.9;
const LEAVING = 0.8;
/** How much of its brightness is added over what is in front */
const GLOW = 0.2;
/** How much of the light of the sun is left on the scene, as there is no darkness around it */
const SUNLIGHT = 0.4 * 0.55;

/** Only one weather and one terrain, but each room apart */
export type FieldSlot = 'weather' | 'terrain' | SeenRoomId;

/** What is seen over what: the rooms over the weather, and the weather over the terrain */
const heightOf = (slot: FieldSlot) => (slot === 'terrain' ? 0 : slot === 'weather' ? 1 : 2);

export interface FieldEffect {
  id: SceneryId;
  /** It starts now, so it is seen coming. Without it, it was already there */
  starting?: boolean;
  ending?: boolean;
}

export interface OwnFieldOptions {
  /** Whether nothing may move: then it is only heard */
  still: () => boolean;
  sound: (sound: MoveSound) => void;
  loop: (sound: FieldSound) => FieldLoop;
}

interface Presence {
  id: FieldEffect['id'];
  slot: FieldSlot;
  /** Seconds it has been there */
  t: number;
  /** When it was told to leave */
  left: number | null;
  settled: boolean;
  loop: FieldLoop;
}

interface Layers {
  /** The size of the scene they are made for */
  width: number;
  height: number;
  veil: HTMLElement;
  sun: HTMLElement;
  wash: HTMLElement;
  back: CanvasRenderingContext2D | null;
  front: CanvasRenderingContext2D | null;
  glow: CanvasRenderingContext2D | null;
}

/** How strongly it is drawn and heard, from 0 to 1 */
const strength = ({ t, left, settled }: Presence): number =>
  (settled ? 1 : span(t, 0, COMING)) * (left === null ? 1 : 1 - span(t, left, left + LEAVING));

export class OwnField {
  /** From what is below to what is over it */
  private presences: Presence[] = [];
  private clock: gsap.core.Tween | null = null;
  private at = 0;
  /** Half pictures of real time, to know when to draw the next one */
  private half = -1;
  private layers: Layers | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly options: OwnFieldOptions,
  ) {}

  /** What there is from now on in a slot; what there was leaves */
  set(slot: FieldSlot, effect: FieldEffect | null): void {
    const current = this.presences.find((it) => it.slot === slot && it.left === null);
    const next = effect?.ending ? null : effect;
    if (current?.id === next?.id) {
      return;
    }
    if (current) {
      current.left = current.t;
    }
    if (next) {
      this.presences.push({
        id: next.id,
        slot,
        t: 0,
        left: null,
        settled: !next.starting,
        loop: this.options.loop(FIELD_SOUNDS[next.id]),
      });
      this.presences.sort((a, b) => heightOf(a.slot) - heightOf(b.slot));
      if (!this.clock) {
        this.run();
      }
      this.show();
    }
  }

  /** Takes everything away at once */
  close(): void {
    this.clock?.kill();
    this.clock = null;
    this.presences.forEach(({ loop }) => loop.stop());
    this.presences = [];
    this.clear();
  }

  /** On GSAP's clock, so it goes as fast as the battle and stops when the page waits */
  private run(): void {
    const clock = gsap.to({}, { duration: 1, ease: 'none', repeat: -1 });
    this.at = 0;
    clock.eventCallback('onUpdate', () => this.tick(clock.totalTime()));
    this.clock = clock;
  }

  private tick(now: number): void {
    const passed = Math.max(0, now - this.at);
    this.at = now;
    this.presences = this.presences.filter((presence) => {
      const before = presence.t;
      presence.t += passed;
      if (!presence.settled) {
        SCENERIES[presence.id].sounds
          .filter(([at]) => at > before && at <= presence.t)
          .forEach(([, sound]) => this.options.sound(sound));
      }
      const gone = presence.left !== null && presence.t - presence.left >= LEAVING;
      if (gone) {
        presence.loop.stop();
      }
      return !gone;
    });
    if (!this.presences.length) {
      this.close();
      return;
    }
    // At 60 frames a second each picture takes two of them, so its two sides take turns. While a
    // move is seen, which is drawn on the first frame, both go on the second one
    const half = Math.floor(gsap.ticker.time * PICTURES * 2);
    if (half === this.half) {
      return;
    }
    const late = half > this.half + 1;
    const second = half % 2 === 1;
    this.half = half;
    const move = !!this.root.querySelector(':scope > .own-front');
    const sides = { back: second || late, front: second === move || late };
    if (sides.back || sides.front) {
      this.show(sides);
    }
  }

  private show(sides = { back: true, front: true }): void {
    this.presences.forEach((presence) => presence.loop.level(strength(presence)));
    if (this.options.still()) {
      this.clear();
    } else if (this.root.ownerDocument.visibilityState !== 'hidden') {
      this.paint(sides);
    }
  }

  private paint(sides: Record<'back' | 'front', boolean>): void {
    const { width, height, veil, sun, wash, back, front, glow } = this.fit();
    const frame = frameAt(() => undefined, 0, SCENERY);
    const washes: NonNullable<Frame['wash']>[] = [];
    for (const presence of this.presences) {
      SCENERIES[presence.id].draw(presence.t, strength(presence), frame);
      if (frame.wash) {
        washes.push(frame.wash);
        frame.wash = null;
      }
    }
    // It covers the whole scene, and what does not fit is cut off at both sides
    const scale = Math.max(width / SCENERY.w, height / SCENERY.h);
    const x = (width - SCENERY.w * scale) / 2;
    const y = (height - SCENERY.h * scale) / 2;
    style(veil, 'opacity', `${cl(frame.dim * 1.15)}`);
    style(wash, 'background', over(washes));
    style(
      sun,
      'background',
      frame.light
        .map(([lx, ly, r, colour, amount]) => {
          const alpha = (part: number) =>
            `rgba(${colour},${(amount * SUNLIGHT * part).toFixed(3)})`;
          const place = `${Math.round(x + lx * scale)}px ${Math.round(y + ly * scale)}px`;
          return `radial-gradient(circle ${Math.round(r * scale)}px at ${place}, ${alpha(1)}, ${alpha(0.35)} 40%, ${alpha(0)})`;
        })
        .join(),
    );
    const unit = dotOf(width) / DOT;
    if (x < 0) {
      const [left, right] = [-x / scale, (width - x) / scale];
      frame.back = seen(frame.back, left, right);
      frame.front = seen(frame.front, left, right);
    }
    if (back && sides.back) {
      paintPixels(back, frame.back, scale / unit, x / unit, y / unit);
    }
    if (front && sides.front) {
      paintPixels(front, frame.front, scale / unit, x / unit, y / unit);
    }
    if (front && glow && sides.front) {
      const { width: wide, height: tall } = glow.canvas;
      glow.clearRect(0, 0, wide, tall);
      glow.drawImage(front.canvas, 0, 0, wide, tall);
    }
  }

  /** The layers for the size the scene has now, which changes with the window */
  private fit(): Layers {
    const width = this.root.clientWidth || this.root.offsetWidth;
    const height = this.root.clientHeight || this.root.offsetHeight;
    if (this.layers?.width === width && this.layers.height === height) {
      return this.layers;
    }
    this.clear();
    const dot = dotOf(width);
    const dots = [Math.ceil(width / dot), Math.ceil(height / dot)] as const;
    const covered = [dots[0] * dot, dots[1] * dot] as const;
    // Behind the Pokémon, which are in the second level of the scene…
    const veil = this.layer('div', '1', width, height);
    veil.style.background = 'rgb(12 14 44)';
    const sun = this.layer('div', '1', width, height);
    const back = this.canvas('1', dots, covered);
    // …and in front of them, under the boxes of HP of the third one
    const front = this.canvas('2', dots, covered);
    const small = dots.map((size) => Math.round((size * DOT) / GLOW_UNITS)) as [number, number];
    const glow = this.canvas('2', small, covered);
    if (glow) {
      glow.canvas.style.opacity = `${GLOW}`;
      glow.canvas.style.imageRendering = 'auto';
    }
    for (const lit of [sun, glow?.canvas]) {
      if (lit) {
        // Where the second one is unknown the first one stays, which is close
        lit.style.mixBlendMode = 'screen';
        lit.style.mixBlendMode = 'plus-lighter';
      }
    }
    const wash = this.layer('div', '2', width, height);
    return (this.layers = { width, height, veil, sun, wash, back, front, glow });
  }

  private clear(): void {
    if (this.layers) {
      this.root.querySelectorAll(':scope > .own-field').forEach((layer) => layer.remove());
      this.layers = null;
    }
  }

  private canvas(
    zIndex: string,
    [width, height]: readonly [number, number],
    [wide, tall]: readonly [number, number],
  ): CanvasRenderingContext2D | null {
    const canvas = this.layer('canvas', zIndex, wide, tall);
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    canvas.style.imageRendering = 'pixelated';
    return canvas.getContext('2d', { willReadFrequently: true });
  }

  private layer<K extends 'div' | 'canvas'>(
    name: K,
    zIndex: string,
    width: number,
    height: number,
  ): HTMLElementTagNameMap[K] {
    const element = this.root.ownerDocument.createElement(name);
    element.className = 'own-field';
    element.setAttribute('aria-hidden', 'true');
    Object.assign(element.style, {
      position: 'absolute',
      left: '0',
      top: '0',
      width: `${width}px`,
      height: `${height}px`,
      maxWidth: 'none',
      pointerEvents: 'none',
      zIndex,
    });
    // Under a move that is on the scene already, as one that waits for its next turn
    this.root.insertBefore(element, this.root.querySelector(':scope > .own-cover'));
    return element;
  }
}

const dotOf = (width: number): number => (width < PHONE_WIDTH ? DOT_PIXELS.phone : DOT_PIXELS.wide);

/** Without the marks that are cut off at the sides of a narrow scene, which cost as much as the rest */
function seen(marks: Marks, left: number, right: number): Marks {
  const near = (x: number, r: number) => x + 2 * r > left && x - 2 * r < right;
  return {
    ...marks,
    ln: marks.ln.filter(([points, width]) => {
      const xs = points.map(([x]) => x);
      return Math.max(...xs) + width > left && Math.min(...xs) - width < right;
    }),
    gl: marks.gl.filter(([, x, , r]) => near(x, r)),
    puff: marks.puff.filter(([x, , r]) => near(x, r)),
  };
}

/** What does not change is left alone, so the page has nothing to paint again */
function style(element: HTMLElement, name: 'opacity' | 'background', value: string): void {
  if (element.dataset[name] !== value) {
    element.dataset[name] = value;
    element.style[name] = value;
  }
}

/** The one colour that looks like all of them, one over another */
function over(washes: NonNullable<Frame['wash']>[]): string {
  let colour = [0, 0, 0];
  let alpha = 0;
  for (const [channels, amount] of washes) {
    const all = amount + alpha * (1 - amount);
    const above = channels.split(',').map(Number);
    if (all > 0) {
      colour = colour.map((below, at) => (above[at] * amount + below * alpha * (1 - amount)) / all);
    }
    alpha = all;
  }
  return `rgba(${colour.map(Math.round).join()},${alpha.toFixed(3)})`;
}
