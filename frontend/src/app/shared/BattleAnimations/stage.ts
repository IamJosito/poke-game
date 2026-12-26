/** Where an animation happens */
export interface Stage {
  /** The scene, positioned, which the effects are drawn over */
  root: HTMLElement;
  attacker: HTMLImageElement;
  defender: HTMLImageElement;
  /** Whether the one attacking is the rival, seen from the front */
  attackerIsRival: boolean;
}

/** An animation that is on the scene */
export interface Playback {
  readonly finished: Promise<void>;
  cancel(): void;
}
