/**
 * Plays the own animations over the battle. The Pokémon and the backdrop stay the elements of the
 * page: the effects are drawn on two canvases, behind and in front of the Pokémon, and the light of
 * each side is added by a canvas of its own, as only a whole canvas can add its colours to the page.
 */
import { gsap } from 'gsap';
import type { Playback, Stage } from '../stage';
import { Body, DOT, Fighter, Frame, frameAt, heldLight, Marks, OwnMove, Place } from './frame';
import { cl } from './maths';
import { paintPixels } from './pixels';

/** Pictures a second, of real time: a faster battle does not draw more */
export const PICTURES = 30;
/** Pixels of a dot: as big as those of the sprites on a wide scene and on that of a phone */
export const DOT_PIXELS = { wide: 3, phone: 2 };
export const PHONE_WIDTH = 500;
/** How many units a pixel of the canvases of light takes: they are blurry anyway */
const LIGHT_UNITS = 2;
export const GLOW_UNITS = 8;
/** The mouth of each Pokémon of the design from its middle, as a part of its height */
const MOUTH = { back: [38 / 124, -36 / 124], front: [-34 / 100, -6 / 100] };
/** How tall a wide, flat sprite counts at least, as a part of its place */
const FLATTEST = 0.6;
/** The most copies of the attacker there are at once, those of Double Team */
const GHOSTS = 6;
/**
 * What a tremor moves, besides the picture behind and the effects. The plain layers of a weather
 * stay, or they would show their edge
 */
const TREMBLING = '.pg-plat, .cb-mon, canvas.own-field, canvas.own-standing';
/** The most the hot air moves the scene to a side, in units */
const WAVE = 4;
/** The length of a wave of hot air, in units */
const RIPPLE = Math.PI * 17;
const SVG = 'http://www.w3.org/2000/svg';
/** The place of a Pokémon that waits is tinted wherever its sprite is thrown */
const WIDE = { x: '-1', y: '-1', width: '3', height: '3' };
const SAME_COLOURS = '1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0';

export interface OwnSceneOptions {
  /** Calm motion: no tremors, flashes nor ripples, and the Pokémon stay put */
  calm: boolean;
  sound: (cue: OwnMove['sounds'][number][1]) => () => void;
  /**
   * It stays on the scene between two turns of a move, under those of the others. It only touches
   * the place of the attacker, as its sprite is moved by whatever happens to it meanwhile
   */
  waiting?: boolean;
  /** While it waits, the defender is out of sight too, as with Sky Drop */
  both?: boolean;
  /** It is only a picture that stays in front of the attacker, whose place it does not touch */
  standing?: boolean;
}

/** What is seen on the scene between two turns of a move, once and again */
export interface Wait {
  /** Lets its last round end, which is how the next turn starts */
  settled(): Promise<void>;
  stop(): void;
}

interface Actor {
  element: HTMLElement;
  fighter: Fighter;
  tint: SVGElement;
  filter: string;
}

type Box = Record<'left' | 'top' | 'width' | 'height', number>;

let scenes = 0;

export class OwnScene {
  /** Where the Pokémon really are, in units */
  readonly place: Place;
  /** Pixels of the page a unit takes */
  private readonly unit: number;
  private readonly id = `own-${++scenes}`;
  private readonly document: Document;
  private readonly root: HTMLElement;
  private readonly attacker: Actor;
  private readonly defender: Actor;
  /** Where the attacker rests */
  private readonly attackerBox: Box;
  private readonly ghosts: Actor[] = [];
  private readonly ghostLayer: HTMLElement;
  private readonly filters: SVGElement;
  private readonly wave: { shift: SVGElement; size: SVGElement };
  private readonly back: CanvasRenderingContext2D | null;
  private readonly front: CanvasRenderingContext2D | null;
  private readonly backLight: CanvasRenderingContext2D | null;
  private readonly frontLight: CanvasRenderingContext2D | null;
  private readonly glow: CanvasRenderingContext2D | null;
  private readonly veil: HTMLElement;
  private readonly wash: HTMLElement;
  private readonly ripple: HTMLElement;
  private readonly flash: HTMLElement;
  private readonly layers: Element[] = [];
  private readonly trembling: HTMLElement[];
  private readonly backdropAt: string[];
  /** Puts back the inline styles of what is not ours */
  private readonly restore: (() => void)[] = [];
  private beat = 0;
  private backUsed = false;

  constructor(
    stage: Stage,
    private readonly animation: OwnMove,
    private readonly options: OwnSceneOptions,
  ) {
    this.root = stage.root;
    this.document = stage.root.ownerDocument;
    const width = stage.root.clientWidth || stage.root.offsetWidth;
    const height = stage.root.clientHeight || stage.root.offsetHeight;
    const dot = width < PHONE_WIDTH ? DOT_PIXELS.phone : DOT_PIXELS.wide;
    this.unit = dot / DOT;
    this.attackerBox = this.box(stage.attacker);
    this.filters = this.svg('svg', { width: '0', height: '0', 'aria-hidden': 'true' });
    Object.assign(this.filters.style, { position: 'absolute', pointerEvents: 'none' });
    // Nobody else may be moving what a picture that stays leaves alone
    const element = (image: HTMLElement, held?: boolean) =>
      options.standing ? this.document.createElement('i') : (held && image.parentElement) || image;
    this.attacker = this.actor(
      element(stage.attacker, options.waiting),
      this.fighter(stage.attacker, stage.attackerIsRival),
    );
    this.defender = this.actor(
      element(stage.defender, options.both),
      this.fighter(stage.defender, !stage.attackerIsRival),
    );
    this.place = {
      w: width / this.unit,
      h: height / this.unit,
      attacker: this.attacker.fighter,
      defender: this.defender.fighter,
      dir: stage.attackerIsRival ? -1 : 1,
    };
    this.wave = this.hotAir(width, height);

    const dots = { width: Math.ceil(width / dot), height: Math.ceil(height / dot), scale: dot };
    const lit = {
      width: Math.ceil(this.place.w / LIGHT_UNITS),
      height: Math.ceil(this.place.h / LIGHT_UNITS),
      scale: LIGHT_UNITS * this.unit,
    };
    // Behind the Pokémon, which are in the second level of the scene…
    this.veil = this.cover('1');
    this.backLight = this.canvas('own-light', '1', lit);
    this.back = this.canvas('own-back', '1', dots, true);
    this.ghostLayer = this.cover('1');
    // …and in front of them, under the boxes of HP of the third one
    this.front = this.canvas('own-front', '2', dots, true);
    this.frontLight = this.canvas('own-light', '2', lit);
    this.wash = this.cover('2');
    this.ripple = this.cover('2');
    this.flash = this.cover('2');
    // What waits never flashes, so it is left like this
    Object.assign(this.flash.style, { background: '#fff', opacity: '0' });
    this.glow = this.context(
      Math.round(this.place.w / GLOW_UNITS),
      Math.round(this.place.h / GLOW_UNITS),
    );
    for (const canvas of [this.backLight, this.frontLight]) {
      if (canvas) {
        // Where the second one is unknown the first one stays, which is close
        canvas.canvas.style.mixBlendMode = 'screen';
        canvas.canvas.style.mixBlendMode = 'plus-lighter';
      }
    }
    stage.root.append(this.filters);
    this.layers.push(this.filters);

    const pictures = [this.backLight, this.back, this.front, this.frontLight].flatMap((it) =>
      it ? [it.canvas] : [],
    );
    this.trembling = [
      ...stage.root.querySelectorAll<HTMLElement>(TREMBLING),
      ...pictures,
      this.ghostLayer,
    ];
    this.backdropAt = (
      this.document.defaultView?.getComputedStyle(stage.root).backgroundPosition || '50% 50%'
    ).split(' ');
    this.keep(stage.root, ['backgroundPosition']);
    this.trembling.forEach((element) => this.keep(element, ['translate']));
  }

  /**
   * Runs it on GSAP's clock, so it goes as fast as the rest of the battle. [over] is what follows
   * it with no picture in between, if it is not cut
   */
  play(over?: () => void): Playback {
    let resolve!: () => void;
    const finished = new Promise<void>((done) => (resolve = done));
    const { duration, sounds } = this.animation;
    const playing: (() => void)[] = [];
    let ended = false;
    const end = (whole = false) => {
      if (ended) {
        return;
      }
      ended = true;
      timeline.kill();
      playing.forEach((stop) => stop());
      this.remove();
      if (whole) {
        over?.();
      }
      resolve();
    };
    const draw = this.drawer();
    const timeline = gsap.timeline({
      onComplete: () => end(true),
      onUpdate: () => draw(timeline.time()),
    });
    timeline.set({}, {}, duration);
    for (const [at, sound] of sounds) {
      timeline.call(() => void playing.push(this.options.sound(sound)), [], at);
    }
    this.show(0);
    return { finished, cancel: () => end() };
  }

  /** Repeats it, with no sound, until it is stopped */
  loop(): Wait {
    let resolve!: () => void;
    const settled = new Promise<void>((done) => (resolve = done));
    const draw = this.drawer();
    const { duration } = this.animation;
    const round = { t: 0 };
    let last = false;
    let over = false;
    const rounds = gsap.to(round, {
      t: duration,
      duration,
      ease: 'none',
      repeat: -1,
      onRepeat: () => {
        if (last && !over) {
          over = true;
          rounds.pause();
          this.show(duration);
          resolve();
        }
      },
      onUpdate: () => {
        if (!over) {
          draw(round.t);
        }
      },
    });
    this.show(0);
    return {
      settled: () => {
        last = true;
        return settled;
      },
      stop: () => {
        if (this.filters.isConnected) {
          rounds.kill();
          this.remove();
          resolve();
        }
      },
    };
  }

  /** Leaves its first instant on the scene, until it is taken away */
  stand(): Pick<Wait, 'stop'> {
    this.show(0);
    this.front?.canvas.classList.add('own-standing');
    return { stop: () => this.remove() };
  }

  /** Shows an instant, as many times a second as there are pictures */
  private drawer(): (t: number) => void {
    let last = -1;
    return (t) => {
      const picture = Math.floor(gsap.ticker.time * PICTURES);
      if (picture !== last) {
        last = picture;
        this.show(t);
      }
    };
  }

  /** Shows an instant of the animation, whatever was shown before */
  show(t: number): void {
    const s = frameAt(this.animation.draw, t, this.place);
    this.veil.style.background = `rgb(12 14 44 / ${cl(s.dim * 1.15)})`;
    this.paintLights(this.backLight, s, 0.55);
    this.paintBack(s.back);
    this.pose(this.attacker, s.a);
    if (!this.options.waiting || this.options.both) {
      this.pose(this.defender, s.d);
    }
    if (!this.options.waiting) {
      this.trail(s.ghost);
    }
    if (this.front) {
      paintPixels(this.front, s.front);
    }
    this.paintLights(this.frontLight, s, 0.14, s.front.dome.length ? 0.2 : s.glow);
    if (this.options.waiting) {
      return;
    }
    this.wash.style.background = s.wash ? `rgb(${s.wash[0].replaceAll(',', ' ')})` : '';
    this.wash.style.opacity = `${s.wash ? cl(s.wash[1]) : 0}`;
    this.wash.style.mixBlendMode = s.wash?.[2] ?? 'normal';
    this.undulate(s);
    this.flash.style.opacity = `${this.options.calm ? 0 : cl(s.flash * 0.7)}`;
    this.tremble(s.shake);
  }

  /** Takes every layer away and leaves the Pokémon as they were */
  remove(): void {
    this.layers.forEach((layer) => layer.remove());
    this.restore.forEach((undo) => undo());
  }

  /** Many animations have nothing behind: that canvas is left alone once it is clear */
  private paintBack(marks: Marks): void {
    const used = Object.values(marks).some((some) => some.length > 0);
    if (this.back && (used || this.backUsed)) {
      paintPixels(this.back, marks);
    }
    this.backUsed = used;
  }

  private paintLights(
    g: CanvasRenderingContext2D | null,
    s: Frame,
    strength: number,
    glow = 0,
  ): void {
    if (!g) {
      return;
    }
    const { w, h } = this.place;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    g.setTransform(1 / LIGHT_UNITS, 0, 0, 1 / LIGHT_UNITS, 0, 0);
    g.globalCompositeOperation = 'lighter';
    if (glow && this.glow && this.front) {
      const { canvas } = this.glow;
      this.glow.clearRect(0, 0, canvas.width, canvas.height);
      this.glow.drawImage(this.front.canvas, 0, 0, canvas.width, canvas.height);
      g.imageSmoothingQuality = 'high';
      g.globalAlpha = glow;
      g.drawImage(canvas, 0, 0, w, h);
      g.globalAlpha = 0.14;
      g.drawImage(canvas, -12, -8, w + 24, h + 16);
      g.globalAlpha = 1;
    }
    const held = heldLight(s);
    for (const [x, y, r, colour, amount] of s.light) {
      if (amount <= 0.01) {
        continue;
      }
      const alpha = cl(amount) * strength * held;
      const gradient = g.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, `rgba(${colour},${alpha})`);
      gradient.addColorStop(0.4, `rgba(${colour},${alpha * 0.35})`);
      gradient.addColorStop(1, `rgba(${colour},0)`);
      g.fillStyle = gradient;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  private pose({ element, tint, filter }: Actor, body: Body): void {
    if (!this.options.calm) {
      const { x, y, s, rot, op } = body;
      if (!this.options.waiting) {
        element.style.transform = this.moved(x, y, s, rot, element);
      }
      element.style.opacity = `${cl(op)}`;
    }
    const colour = colours(body);
    if (colour) {
      tint.setAttribute('values', colour);
    }
    element.style.filter = colour ? filter : '';
  }

  /** It turns around its middle, but its size changes from its feet */
  private moved(x: number, y: number, s: number, rot: number, element: HTMLElement): string {
    const { h } = element === this.defender.element ? this.place.defender : this.place.attacker;
    const px = (units: number) => `${Math.round(units) * this.unit}px`;
    return `translate(${px(x)}, ${px(y + (h * (1 - s)) / 2)}) rotate(${rot}rad) scale(${s})`;
  }

  /** The copies of the attacker that a dash leaves behind */
  private trail(bodies: Partial<Body>[]): void {
    if (this.options.calm) {
      return;
    }
    while (this.ghosts.length < Math.min(bodies.length, GHOSTS)) {
      this.ghosts.push(this.ghost());
    }
    this.ghosts.forEach((ghost, index) => {
      const body = bodies[index];
      ghost.element.style.display = body ? '' : 'none';
      if (body) {
        this.pose(ghost, { x: 0, y: 0, s: 1, rot: 0, op: 1, hit: 0, tint: null, ...body });
      }
    });
  }

  private ghost(): Actor {
    const { element, fighter } = this.attacker;
    const copy = element.cloneNode() as HTMLElement;
    copy.removeAttribute('data-bt');
    copy.setAttribute('alt', '');
    const { left, top, width, height } = this.attackerBox;
    Object.assign(copy.style, {
      position: 'absolute',
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
      height: `${height}px`,
      maxWidth: 'none',
      objectFit: 'contain',
      objectPosition: '50% 100%',
      imageRendering: 'pixelated',
    });
    this.ghostLayer.append(copy);
    return this.actor(copy, fighter);
  }

  private tremble(shake: number): void {
    if (this.options.calm) {
      return;
    }
    const shift = shake * (++this.beat % 2 ? 1 : -1) * this.unit;
    const [x, y] = this.backdropAt;
    this.root.style.backgroundPosition = shift ? `calc(${x} + ${shift}px) ${y ?? '50%'}` : '';
    this.trembling.forEach((element) => (element.style.translate = shift ? `${shift}px` : ''));
  }

  /** The hot air moves everything under it, in browsers that can do it */
  private undulate({ t, wobble }: Frame): void {
    const on = wobble > 0.1 && !this.options.calm;
    this.ripple.style.setProperty('backdrop-filter', on ? `url("#${this.id}-air")` : '');
    if (!on) {
      return;
    }
    const steps = 2 * WAVE + 1;
    // Below zero, as the filter tells where each row comes from
    const slope = (-2 * Math.min(wobble, WAVE)) / steps;
    this.wave.shift.setAttribute('dy', `${-((t * 14 * 8.5) % RIPPLE) * this.unit}`);
    this.wave.size.setAttribute('slope', `${slope}`);
    this.wave.size.setAttribute('intercept', `${0.5 - slope / 2}`);
  }

  /**
   * A filter that moves each row to a side as far as the red of a picture says. The picture is a
   * wave as tall as the scene and one more, so it can go up without end
   */
  private hotAir(width: number, height: number): { shift: SVGElement; size: SVGElement } {
    const rows = Math.ceil(height + RIPPLE * this.unit);
    const waves = this.document.createElement('canvas');
    waves.width = 1;
    waves.height = rows;
    const g = waves.getContext('2d');
    for (let y = 0; g && y < rows; y++) {
      const red = 127.5 + 127.5 * Math.sin(y / this.unit / 8.5);
      g.fillStyle = `rgb(${Math.round(red)} 128 0)`;
      g.fillRect(0, y, 1, 1);
    }
    const area = { x: '0', y: '0' };
    const filter = this.svg('filter', {
      ...area,
      id: `${this.id}-air`,
      width: `${width}`,
      // Whatever is outside is lost, even before it is moved
      height: `${rows}`,
      filterUnits: 'userSpaceOnUse',
      primitiveUnits: 'userSpaceOnUse',
      'color-interpolation-filters': 'sRGB',
    });
    const picture = this.svg('feImage', {
      ...area,
      width: `${width}`,
      height: `${rows}`,
      preserveAspectRatio: 'none',
      result: 'waves',
      ...(g ? { href: waves.toDataURL() } : {}),
    });
    const shift = this.svg('feOffset', { in: 'waves', dx: '0', dy: '0' });
    const size = this.svg('feFuncR', { type: 'linear' });
    // Whole units, as the rest of the scene is made of dots
    const levels = Array.from({ length: 2 * WAVE + 1 }, (_, level) => level / (2 * WAVE));
    const whole = this.svg('feFuncR', { type: 'discrete', tableValues: levels.join(' ') });
    const transfers = [size, whole].map((part) => {
      const transfer = this.svg('feComponentTransfer', {});
      transfer.append(part);
      return transfer;
    });
    transfers[1].setAttribute('result', 'moved');
    const move = this.svg('feDisplacementMap', {
      in: 'SourceGraphic',
      in2: 'moved',
      scale: `${2 * WAVE * this.unit}`,
      xChannelSelector: 'R',
      // It is always in the middle: rows do not go up or down
      yChannelSelector: 'G',
    });
    filter.append(picture, shift, ...transfers, move);
    this.filters.append(filter);
    return { shift, size };
  }

  private actor(element: HTMLElement, fighter: Fighter): Actor {
    const id = `${this.id}-tint-${this.filters.childElementCount}`;
    const filter = this.svg('filter', {
      id,
      x: '0',
      y: '0',
      width: '1',
      height: '1',
      ...(this.options.waiting ? WIDE : {}),
      'color-interpolation-filters': 'sRGB',
    });
    const tint = this.svg('feColorMatrix', { type: 'matrix', values: SAME_COLOURS });
    filter.append(tint);
    this.filters.append(filter);
    this.keep(element, ['transform', 'transformOrigin', 'opacity', 'filter']);
    element.style.transformOrigin = `50% calc(100% - ${(fighter.h / 2) * this.unit}px)`;
    return { element, fighter, tint, filter: `url("#${id}")` };
  }

  /** Where the sprite of a Pokémon is seen in its place, which it fills up from the ground */
  private fighter(element: HTMLImageElement, front: boolean): Fighter {
    const { left, top, width, height } = this.box(element);
    const [wide, tall] = [element.naturalWidth || 1, element.naturalHeight || 1];
    const size = Math.min(width, height);
    const seen = element.naturalWidth ? tall * Math.min(width / wide, height / tall) : size;
    const h = Math.max(seen, size * FLATTEST) / this.unit;
    const x = (left + width / 2) / this.unit;
    const foot = (top + height) / this.unit;
    const y = foot - h / 2;
    const [mx, my] = MOUTH[front ? 'front' : 'back'];
    return { x, y, h, foot, mx: x + mx * h, my: y + my * h, k: size / this.unit / 100 };
  }

  /** The place of an element inside the scene, before any zoom of the page */
  private box(element: HTMLElement): Box {
    const { root } = this;
    const base = root.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    const zoom = base.width / (root.offsetWidth || base.width) || 1;
    return {
      left: (box.left - base.left) / zoom - root.clientLeft,
      top: (box.top - base.top) / zoom - root.clientTop,
      width: box.width / zoom,
      height: box.height / zoom,
    };
  }

  /** Remembers inline styles to put them back at the end */
  private keep(element: HTMLElement, names: (keyof CSSStyleDeclaration & string)[]): void {
    const before = Object.fromEntries(names.map((name) => [name, element.style[name] ?? '']));
    this.restore.push(() => void Object.assign(element.style, before));
  }

  private cover(zIndex: string): HTMLElement {
    return this.layer(this.document.createElement('div'), 'own-cover', zIndex, {
      width: '100%',
      height: '100%',
    });
  }

  private canvas(
    name: string,
    zIndex: string,
    size: { width: number; height: number; scale: number },
    pixels = false,
  ): CanvasRenderingContext2D | null {
    const context = this.context(size.width, size.height, pixels);
    if (context) {
      this.layer(context.canvas, name, zIndex, {
        width: `${size.width * size.scale}px`,
        height: `${size.height * size.scale}px`,
        // The scene is pixelated, but its light is not
        imageRendering: pixels ? 'pixelated' : 'auto',
      });
    }
    return context;
  }

  private context(width: number, height: number, read = false): CanvasRenderingContext2D | null {
    const canvas = this.document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    return canvas.getContext('2d', { willReadFrequently: read });
  }

  private layer<T extends HTMLElement>(
    element: T,
    name: string,
    zIndex: string,
    style: Partial<CSSStyleDeclaration>,
  ): T {
    element.className = name;
    element.setAttribute('aria-hidden', 'true');
    Object.assign(element.style, {
      position: 'absolute',
      left: '0',
      top: '0',
      maxWidth: 'none',
      pointerEvents: 'none',
      zIndex,
      ...style,
    });
    this.root.append(element);
    this.layers.push(element);
    return element;
  }

  private svg(name: string, attributes: Record<string, string>): SVGElement {
    const element = this.document.createElementNS(SVG, name);
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
    return element;
  }
}

/** The matrix that puts the tint and the white of a blink over a sprite; none when it has neither */
function colours({ tint, hit }: Body): string | null {
  const over: [colour: number[], amount: number][] = [];
  if (tint && tint[1] > 0.01) {
    const colour = [1, 3, 5].map((at) => parseInt(tint[0].slice(at, at + 2), 16) / 255);
    over.push([colour, cl(tint[1])]);
  }
  if (hit > 0.02) {
    over.push([[1, 1, 1], cl(hit) * 0.85]);
  }
  if (!over.length) {
    return null;
  }
  let kept = 1;
  let added = [0, 0, 0];
  for (const [colour, amount] of over) {
    kept *= 1 - amount;
    added = added.map((value, channel) => value * (1 - amount) + colour[channel] * amount);
  }
  const rows = added.map((value, channel) =>
    [0, 1, 2, 3].map((column) => (column === channel ? kept : 0)).concat(value),
  );
  return [...rows, [0, 0, 0, 1, 0]].flat().join(' ');
}
