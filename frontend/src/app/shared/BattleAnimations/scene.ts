/**
 * Plays Showdown's animations over our own battle. It is a port of `BattleScene` of
 * pokemon-showdown-client (battle-animations.ts, MIT, by Guangcong Luo) to GSAP, with the scene
 * of the design: the line between both Pokémon stands for Showdown's depth, so every animation is
 * scaled to wherever they are.
 */
import { gsap } from 'gsap';
import { curves, LINEAR } from './easing';
import {
  AnimData,
  AnimScene,
  BackdropChain,
  BattleSprite,
  EffectHandle,
  ScenePos,
  SpriteData,
} from './scene-types';

/** Distance between both Pokémon that the animations are drawn for */
const REFERENCE = 246;
const FADE = 0.1;
const EXPLODE = 0.2;
/** Height at which Showdown's backdrop rests */
const BACKDROP_TOP = -90;

/** Where an animation happens */
export interface Stage {
  /** The scene, positioned, which the effects are drawn over */
  root: HTMLElement;
  attacker: HTMLImageElement;
  defender: HTMLImageElement;
  /** Whether the one attacking is the rival, seen from the front */
  attackerIsRival: boolean;
  /** The picture behind, for the moves that shake the ground */
  backdrop?: HTMLElement;
}

export interface SceneOptions {
  /** Calm motion: the Pokémon stay put and the backgrounds do not change */
  calm: boolean;
}

interface Point {
  x: number;
  y: number;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
  opacity: number;
}

export interface Playback {
  readonly finished: Promise<void>;
  cancel(): void;
}

class Sprite implements BattleSprite {
  x = 0;
  y = 0;
  z: number;
  readonly isMissedPokemon = false;
  /** Seconds at which its last movement ends */
  private time = 0;

  constructor(
    private readonly scene: ShowdownScene,
    readonly element: HTMLImageElement,
    readonly isFrontSprite: boolean,
  ) {
    this.z = isFrontSprite ? 200 : 0;
  }

  get sp(): SpriteData {
    // The size that makes a copy of the sprite as big as the sprite itself
    const scale = this.scene.scale(this.z, true);
    return {
      url: this.element.currentSrc || this.element.src,
      w: this.element.offsetWidth / scale,
      h: this.element.offsetHeight / scale,
      gen: 5,
    };
  }

  anim(end: ScenePos, transition?: string): this {
    const to = { x: this.x, y: this.y, z: this.z, scale: 1, opacity: 1, time: 500, ...end };
    const duration = to.time / 1000;
    const home = this.scene.base(this.z);
    const base = this.scene.base(to.z);
    const scale = this.scene.scale(to.z, true);
    const relative = scale / this.scene.scale(this.z, true);
    const dx = base.x + to.x * scale - home.x;
    const dy = base.y - to.y * scale - home.y;
    const { main, top } = curves(transition, dy < 0, to.z > 0);
    if (!this.scene.calm) {
      const at = this.time;
      this.scene.timeline
        .to(
          this.element,
          {
            x: dx,
            scaleX: relative * (to.xscale ?? to.scale),
            scaleY: relative * (to.yscale ?? to.scale),
            duration,
            ease: main,
          },
          at,
        )
        .to(this.element, { y: dy, duration, ease: top }, at)
        .to(this.element, { opacity: to.opacity, duration, ease: LINEAR }, at);
    }
    this.time += duration;
    return this;
  }

  delay(time: number): this {
    this.time += time / 1000;
    return this;
  }

  behind(offset: number): number {
    return this.z + (this.isFrontSprite ? 1 : -1) * offset;
  }

  leftof(offset: number): number {
    return this.x + (this.isFrontSprite ? 1 : -1) * offset;
  }
}

export class ShowdownScene implements AnimScene {
  timeOffset = 0;
  readonly battle = { mySide: { x: 0, y: 0, z: 0 } };
  readonly timeline = gsap.timeline({ paused: true });
  readonly calm: boolean;
  private readonly attacker: Sprite;
  private readonly defender: Sprite;
  private readonly near: Point;
  private readonly far: Point;
  private readonly factor: number;
  private readonly effects: HTMLElement;
  private readonly backgrounds: HTMLElement;
  private backdropTime = 0;

  constructor(
    private readonly stage: Stage,
    private readonly effectTable: Record<string, SpriteData>,
    options: SceneOptions,
  ) {
    this.calm = options.calm;
    const attacker = this.center(stage.attacker);
    const defender = this.center(stage.defender);
    this.near = stage.attackerIsRival ? defender : attacker;
    this.far = stage.attackerIsRival ? attacker : defender;
    this.factor = Math.hypot(this.far.x - this.near.x, this.far.y - this.near.y) / REFERENCE || 1;
    this.attacker = new Sprite(this, stage.attacker, stage.attackerIsRival);
    this.defender = new Sprite(this, stage.defender, !stage.attackerIsRival);
    this.backgrounds = this.layer('bt-backgrounds', '0');
    // Over the picture behind and under the Pokémon, as in Showdown
    if (stage.backdrop) {
      stage.backdrop.after(this.backgrounds);
    } else {
      stage.root.prepend(this.backgrounds);
    }
    this.effects = this.layer('bt-effects', '3');
    stage.root.append(this.effects);
    this.timeline.set([stage.attacker, stage.defender], { transformOrigin: '50% 50%' }, 0);
  }

  /** The point of the scene at a depth, on the line from the player's Pokémon to the rival's */
  base(z: number): Point {
    const depth = z / 200;
    return {
      x: this.near.x + (this.far.x - this.near.x) * depth,
      y: this.near.y + (this.far.y - this.near.y) * depth,
    };
  }

  /** How big things look at a depth. The sprites of Black and White shrink faster */
  scale(z: number, gen5 = false): number {
    const depth = gen5 ? 2 - z / 200 : 1.5 - (0.5 * z) / 200;
    return Math.max(0.1, depth) * this.factor;
  }

  /** Runs one animation of a table, the attacker first */
  run(animation: AnimData): void {
    animation.anim(this, [this.attacker, this.defender]);
  }

  /** Something that happens at a moment of the animation, such as its sound */
  at(seconds: number, action: () => void): void {
    this.timeline.call(action, [], seconds);
  }

  play(): Playback {
    let resolve!: () => void;
    const finished = new Promise<void>((done) => (resolve = done));
    let over = false;
    const end = () => {
      if (over) {
        return;
      }
      over = true;
      this.timeline.kill();
      this.effects.remove();
      this.backgrounds.remove();
      const moved = [this.stage.attacker, this.stage.defender, this.stage.backdrop];
      gsap.set(
        moved.filter((element) => !!element),
        { clearProps: 'transform,transformOrigin,opacity' },
      );
      resolve();
    };
    // A last empty step, so an animation with nothing to show still ends
    this.timeline.set({}, {}, Math.max(this.timeOffset / 1000, this.timeline.duration(), 0.001));
    this.timeline.eventCallback('onComplete', end);
    this.timeline.play();
    return { finished, cancel: end };
  }

  wait(time: number): void {
    this.timeOffset += time;
    this.timeline.set({}, {}, this.timeOffset / 1000);
  }

  showEffect(
    effect: string | SpriteData,
    start: ScenePos,
    end: ScenePos,
    transition: string,
    after?: string,
    css?: Record<string, string>,
  ): EffectHandle {
    const data = this.data(effect);
    const element = this.stage.root.ownerDocument.createElement(data.url ? 'img' : 'div');
    if (data.url) {
      element.setAttribute('src', data.url);
      element.setAttribute('alt', '');
    } else if (typeof effect === 'string') {
      element.className = `bt-effect--${effect}`;
    }
    Object.assign(element.style, { position: 'absolute', opacity: '0', maxWidth: 'none' }, css);
    this.effects.append(element);
    return this.animateEffect({ element, time: 0 }, data, start, end, transition, after);
  }

  animateEffect(
    handle: EffectHandle,
    effect: string | SpriteData,
    start: ScenePos,
    end: ScenePos,
    transition: string,
    after?: string,
  ): EffectHandle {
    const data = this.data(effect);
    const delay = start.time || 0;
    const from = { ...start, time: delay + this.timeOffset };
    const to: ScenePos = { ...end, time: (end.time || delay + 500) + this.timeOffset };
    for (const key of ['scale', 'xscale', 'yscale'] as const) {
      if (!to[key] && to[key] !== 0 && from[key]) {
        to[key] = from[key];
      }
    }
    const target = { ...from, ...to };
    const first = this.box(from, data);
    const last = this.box(target, data);
    const { main, top } = curves(transition, last.top < first.top, (target.z ?? 0) > 0);
    const element = handle.element;
    const duration = (target.time! - from.time) / 1000;

    let at = handle.time;
    if (from.time) {
      if (!at) {
        this.timeline.set(element, { ...first, opacity: 0 }, 0);
      }
      at += from.time / 1000;
    }
    this.timeline.set(element, { ...first }, at);
    this.timeline
      .to(
        element,
        {
          left: last.left,
          width: last.width,
          height: last.height,
          opacity: last.opacity,
          duration,
          ease: main,
        },
        at,
      )
      .to(element, { top: last.top, duration, ease: top }, at);
    at += duration;

    if (after === 'fade') {
      this.timeline.to(element, { opacity: 0, duration: FADE }, at);
      at += FADE;
    }
    if (after === 'explode') {
      const grown = { ...target, opacity: 0 };
      for (const key of ['scale', 'xscale', 'yscale'] as const) {
        const size = grown[key];
        if (size) {
          grown[key] = size * 3;
        }
      }
      const { left, top: highest, width, height } = this.box(grown, data);
      this.timeline.to(
        element,
        { left, top: highest, width, height, opacity: 0, duration: EXPLODE, ease: LINEAR },
        at,
      );
      at += EXPLODE;
    }
    handle.time = at;
    return handle;
  }

  backgroundEffect(background: string, duration: number, opacity = 1, delay = 0): void {
    if (this.calm) {
      return;
    }
    const element = this.layer('bt-background', '0');
    Object.assign(element.style, { background, backgroundSize: 'cover', opacity: '0' });
    this.backgrounds.append(element);
    const at = delay / 1000;
    this.timeline
      .to(element, { opacity, duration: 0.25 }, at)
      .to(element, { opacity: 0, duration: 0.25 }, at + 0.25 + Math.max(0, duration - 250) / 1000);
  }

  get $bg(): BackdropChain {
    const chain: BackdropChain = {
      delay: (time) => {
        this.backdropTime += time / 1000;
        return chain;
      },
      animate: ({ top = BACKDROP_TOP }, time) => {
        const backdrop = this.stage.backdrop;
        if (backdrop && !this.calm) {
          this.timeline.to(
            backdrop,
            { y: (top - BACKDROP_TOP) * this.factor, duration: time / 1000 },
            this.backdropTime,
          );
        }
        this.backdropTime += time / 1000;
        return chain;
      },
    };
    return chain;
  }

  private data(effect: string | SpriteData): SpriteData {
    return typeof effect === 'string' ? (this.effectTable[effect] ?? { w: 0, h: 0 }) : effect;
  }

  /** Where a picture goes on screen for a place of the scene (`pos` of Showdown) */
  private box(place: ScenePos, data: SpriteData): Box {
    const { x = 0, y = 0, z = 0, scale = 1, opacity = 1 } = place;
    const size = this.scale(z, data.gen === 5);
    const base = this.base(z);
    const width = data.w * size * (place.xscale ?? scale);
    const tall = size * (place.yscale ?? scale);
    const height = data.h * tall;
    const offset = (data.h - (data.y || 0) * 2) * tall;
    return {
      left: base.x + x * size - width / 2,
      top: base.y - y * size - offset / 2,
      width,
      height,
      opacity,
    };
  }

  /** The middle of an element, in the pixels of the scene before any zoom of the page */
  private center(element: HTMLElement): Point {
    const root = this.stage.root.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    const zoom = root.width / (this.stage.root.offsetWidth || root.width) || 1;
    return {
      x: (box.left + box.width / 2 - root.left) / zoom,
      y: (box.top + box.height / 2 - root.top) / zoom,
    };
  }

  private layer(name: string, zIndex: string): HTMLDivElement {
    const element = this.stage.root.ownerDocument.createElement('div');
    element.className = name;
    element.setAttribute('aria-hidden', 'true');
    Object.assign(element.style, {
      position: 'absolute',
      inset: '0',
      overflow: 'hidden',
      pointerEvents: 'none',
      zIndex,
    });
    return element;
  }
}
