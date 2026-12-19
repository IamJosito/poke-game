/**
 * The part of Pokémon Showdown's battle scene that its animations use, with the same names, so the
 * copied animations run unchanged.
 */

/** An image an effect is drawn with: one of `BattleEffects` or the sprite of a Pokémon */
export interface SpriteData {
  url?: string;
  rawHTML?: string;
  w: number;
  h: number;
  y?: number;
  gen?: number;
}

/** A place in Showdown's scene: x sideways, y up, z from the player (0) to the rival (200) */
export interface ScenePos {
  x?: number;
  y?: number;
  z?: number;
  scale?: number;
  xscale?: number;
  yscale?: number;
  opacity?: number;
  /** Milliseconds */
  time?: number;
  display?: string;
}

export interface BattleSprite {
  x: number;
  y: number;
  z: number;
  readonly isFrontSprite: boolean;
  readonly isMissedPokemon: boolean;
  readonly sp: SpriteData & { shiny?: boolean };
  anim(end: ScenePos, transition?: string): BattleSprite;
  delay(time: number): BattleSprite;
  behind(offset: number): number;
  leftof(offset: number): number;
}

/** An effect already on the scene, which can be animated again */
export interface EffectHandle {
  readonly element: HTMLElement;
  /** Seconds at which its last animation ends */
  time: number;
}

export interface BackdropChain {
  delay(time: number): BackdropChain;
  animate(to: { top?: number; bottom?: number }, time: number): BackdropChain;
}

export interface AnimScene {
  timeOffset: number;
  readonly battle: { mySide: { x: number; y: number; z: number } };
  readonly $bg: BackdropChain;
  showEffect(
    effect: string | SpriteData,
    start: ScenePos,
    end: ScenePos,
    transition: string,
    after?: string,
    css?: Record<string, string>,
  ): EffectHandle;
  animateEffect(
    handle: EffectHandle,
    effect: string | SpriteData,
    start: ScenePos,
    end: ScenePos,
    transition: string,
    after?: string,
  ): EffectHandle;
  backgroundEffect(background: string, duration: number, opacity?: number, delay?: number): void;
  wait(time: number): void;
}

export interface AnimData {
  anim(scene: AnimScene, args: BattleSprite[]): void;
}

export type AnimTable = Record<string, AnimData>;
