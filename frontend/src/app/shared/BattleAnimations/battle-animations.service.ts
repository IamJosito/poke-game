import { DOCUMENT } from '@angular/common';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { gsap } from 'gsap';
import { SoundEffect } from '../../sound/sound-effects';
import { SoundService } from '../../sound/sound.service';
import { FeedbackService } from '../Feedback/feedback.service';
import { CALM_MOTION, NO_MOTION } from '../reduced-motion';
import { EffectSpot, glowEffect, statEffect, zapEffect } from './ability-effects';
import { ownAnimation, ownAnimations } from './own/moves';
import type { Wait } from './own/own-scene';
import { DESIGN_MOVE_ANIMS, DESIGN_STATUS_ANIMS } from './design-anims';
import { Playback, ShowdownScene, Stage } from './scene';
import { AnimData } from './scene-types';

export type BattleStatus = 'brn' | 'psn' | 'tox' | 'slp' | 'par' | 'frz' | 'confused' | 'selfhit';

const STATUSES: Record<BattleStatus, { anim: AnimData; sound: SoundEffect }> = {
  brn: { anim: DESIGN_STATUS_ANIMS.brn, sound: 'ember' },
  psn: { anim: DESIGN_STATUS_ANIMS.psn, sound: 'poison' },
  tox: { anim: DESIGN_STATUS_ANIMS.psn, sound: 'poison' },
  slp: { anim: DESIGN_STATUS_ANIMS.slp, sound: 'sleep' },
  par: { anim: DESIGN_STATUS_ANIMS.par, sound: 'zap' },
  frz: { anim: DESIGN_STATUS_ANIMS.frz, sound: 'freeze' },
  confused: { anim: DESIGN_STATUS_ANIMS.confused, sound: 'confuse' },
  selfhit: { anim: DESIGN_STATUS_ANIMS.confusedselfhit, sound: 'hit' },
};

/** The sound of each move that has its own, and the second it plays at. The rest are a throw */
const MOVE_SOUNDS: Record<string, [SoundEffect, number]> = {
  flamethrower: ['ember', 0],
  ember: ['ember', 0],
  growl: ['growl', 0],
  smokescreen: ['smoke', 0],
  scratch: ['slash', 0.45],
  tackle: ['throw', 0.45],
};

/** Moves PokeAPI still calls by an older name */
const RENAMED: Record<string, string> = { vicegrip: 'visegrip' };

/** The id Showdown gives a move: `sand-attack` is `sandattack` */
export function showdownId(move: string): string {
  const id = move.toLowerCase().replace(/[^a-z0-9]/g, '');
  return RENAMED[id] ?? id;
}

/** How long an effect of an ability is waited for, and how long it stays, in seconds */
const EFFECT_WAIT = 1.5;
const EFFECT_LIFE = 3;

/** Fetches what paints the own animations, which is not in the bundle of the battle */
export const OWN_SCENE_LOADER = new InjectionToken<() => Promise<typeof import('./own/own-scene')>>(
  'OWN_SCENE_LOADER',
  { providedIn: 'root', factory: () => () => import('./own/own-scene') },
);

/** What is linked to a part of a move with no picture in between */
export interface PartLinks {
  /** It is already on the scene: whatever was there can go */
  shown?: () => void;
  /** It has just ended, unless it was cut */
  over?: () => void;
}

/** The animations of a battle: those of moves and statuses, the blow, the stats and abilities */
@Injectable({ providedIn: 'root' })
export class BattleAnimationsService {
  private readonly document = inject(DOCUMENT);
  private readonly sound = inject(SoundService);
  private readonly feedback = inject(FeedbackService);
  private readonly calmMotion = inject(CALM_MOTION);
  private readonly noMotion = inject(NO_MOTION);
  private readonly loadScene = inject(OWN_SCENE_LOADER);
  private tables?: ReturnType<typeof loadTables>;

  /** Fetches the animations ahead of the first move, as they are heavy */
  load(): ReturnType<typeof loadTables> {
    return (this.tables ??= loadTables());
  }

  /**
   * Fetches the own animations of the moves of a battle, what paints them and their sounds, before
   * they are used.
   * One that has not arrived when its move is played is fetched then
   */
  async prepare(moves: Iterable<string>): Promise<void> {
    const animations = (
      await Promise.all([...new Set(moves)].map((move) => ownAnimations(move)))
    ).flat();
    if (animations.length) {
      // Asked for again by the first move that needs it
      void this.loadScene().catch(() => undefined);
    }
    this.sound.prepareMoves(animations.flatMap(({ sounds }) => sounds.map(([, sound]) => sound)));
  }

  /**
   * A move of `stage.attacker` on `stage.defender`: its own animation or, until it has one, that of
   * Showdown. Resolves when it is over or aborted
   */
  async playMove(move: string, stage: Stage, signal?: AbortSignal): Promise<void> {
    if (await this.playOwn(move, stage, signal)) {
      return;
    }
    const id = showdownId(move);
    const [sound, at] = MOVE_SOUNDS[id] ?? ['throw', 0];
    if (this.noMotion()) {
      this.sound.play(sound);
      return;
    }
    const { BattleMoveAnims } = await this.load();
    const animation =
      own(DESIGN_MOVE_ANIMS, id) ?? own(BattleMoveAnims, id) ?? DESIGN_MOVE_ANIMS['contactattack'];
    await this.play(animation, stage, sound, at, signal);
  }

  /**
   * An own animation: that of a move by its id, or that of one of its turns (`fire-spin:n`). Gives
   * false when there is none or it cannot be painted, as its files did not arrive
   */
  async playOwn(
    id: string,
    stage: Stage,
    signal?: AbortSignal,
    { shown, over }: PartLinks = {},
  ): Promise<boolean> {
    const animation = await ownAnimation(id);
    if (!animation) {
      return false;
    }
    if (signal?.aborted) {
      return true;
    }
    if (this.noMotion()) {
      // The blow is told right after: only the launch of the move is heard
      const stop = this.sound.playMove(animation.sounds[0][1], gsap.globalTimeline.timeScale());
      signal?.addEventListener('abort', stop, { once: true });
      return true;
    }
    const painter = await this.loadScene().catch(() => null);
    if (!painter) {
      return false;
    }
    if (!signal?.aborted) {
      const scene = new painter.OwnScene(stage, animation, {
        calm: this.calmMotion(),
        sound: (sound) => this.sound.playMove(sound, gsap.globalTimeline.timeScale()),
      });
      const playback = scene.play(over);
      shown?.();
      await this.finish(playback, signal);
    }
    return true;
  }

  /**
   * Gets ready what is seen between two turns of a move (`dive:wait`), which goes on until it is
   * stopped once the function given is called. Nothing when there is none or nothing moves
   */
  async prepareWait(id: string, stage: Stage): Promise<(() => Wait) | null> {
    const animation = await ownAnimation(id);
    const painter = animation && !this.noMotion() && (await this.loadScene().catch(() => null));
    if (!painter) {
      return null;
    }
    const start = () =>
      new painter.OwnScene(stage, animation, {
        calm: this.calmMotion(),
        sound: () => () => undefined,
        waiting: true,
      }).loop();
    return () => {
      let current = start();
      // The player may take long to choose, and turn the phone meanwhile
      const size = () => `${stage.root.clientWidth} ${stage.root.clientHeight}`;
      let drawn = size();
      const Observer = this.document.defaultView?.ResizeObserver;
      const observer =
        Observer &&
        new Observer(() => {
          if (size() !== drawn) {
            drawn = size();
            current.stop();
            current = start();
          }
        });
      observer?.observe(stage.root);
      return {
        settled: () => {
          observer?.disconnect();
          return current.settled();
        },
        stop: () => {
          observer?.disconnect();
          current.stop();
        },
      };
    };
  }

  /** What a status does to `stage.attacker`, the one suffering it */
  async playStatus(status: BattleStatus, stage: Stage, signal?: AbortSignal): Promise<void> {
    const { anim, sound } = STATUSES[status];
    if (this.noMotion()) {
      this.sound.play(sound);
      return;
    }
    await this.play(anim, stage, sound, 0, signal);
  }

  /** A Pokémon is hit: it blinks and trembles, and sparks fly. `power` above 1 is a big blow */
  hit(root: HTMLElement, target: HTMLElement, power = 1): Promise<void> {
    this.sound.play('hit');
    this.feedback.vibrate(power > 1 ? [25, 30, 40] : [30]);
    if (this.noMotion()) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const timeline = gsap.timeline({ onComplete: resolve });
      timeline.to(target, { opacity: 0, duration: 0.07, yoyo: true, repeat: 5, ease: 'none' }, 0);
      if (!this.calmMotion()) {
        timeline
          .to(root, { scale: 1.02, duration: 0.05, yoyo: true, repeat: 1, ease: 'none' }, 0)
          .to(target, { x: 8, duration: 0.05, yoyo: true, repeat: 5, ease: 'none' }, 0)
          .set(target, { x: 0 });
      }
      timeline.call(
        () =>
          this.feedback.sparks(
            target,
            ['#ffffff', '#ffd84a', '#ff9a3c'],
            power > 1 ? 34 : 18,
            power > 1 ? 'star' : 'circle',
          ),
        [],
        0.02,
      );
    });
  }

  /** Arrows run over a Pokémon whose stat changes, with the label of the stat */
  statArrows(root: HTMLElement, target: HTMLElement, label: string, down: boolean): Promise<void> {
    this.sound.play(down ? 'statdown' : 'statup');
    return this.effect(root, target, (spot) => statEffect(this.document, spot, label, down));
  }

  /** A Pokémon glows when its moves get stronger; `color` is that of types other than Fire */
  glow(root: HTMLElement, target: HTMLElement, color?: string): Promise<void> {
    this.sound.play('statup');
    return this.effect(root, target, (spot) => glowEffect(this.document, spot, color));
  }

  /** Yellow bolts blink over a Pokémon that an ability paralyses */
  zap(root: HTMLElement, target: HTMLElement): Promise<void> {
    this.sound.play('zap');
    return this.effect(root, target, (spot) => zapEffect(this.document, spot));
  }

  /** Puts an effect over a Pokémon, in place of the one before, until it has been seen */
  private effect(
    root: HTMLElement,
    target: HTMLElement,
    build: (spot: EffectSpot) => Element[],
  ): Promise<void> {
    if (this.noMotion()) {
      return Promise.resolve();
    }
    const bounds = root.getBoundingClientRect();
    const box = target.getBoundingClientRect();
    const width = root.offsetWidth || bounds.width;
    const zoom = bounds.width / width || 1;
    const layer = this.document.createElement('div');
    layer.className = 'bt-fx';
    layer.setAttribute('aria-hidden', 'true');
    layer.append(
      ...build({
        x: (box.left + box.width / 2 - bounds.left) / zoom,
        y: (box.top + box.height / 2 - bounds.top) / zoom,
        h: box.height / zoom,
        // The scene of the phone is about half as wide
        compact: width < 500,
      }),
    );
    root.querySelector('.bt-fx')?.remove();
    root.append(layer);
    return new Promise((resolve) => {
      gsap
        .timeline({ onComplete: () => layer.remove() })
        .call(resolve, [], EFFECT_WAIT)
        .set({}, {}, EFFECT_LIFE);
    });
  }

  private async play(
    animation: AnimData,
    stage: Stage,
    sound: SoundEffect,
    soundAt: number,
    signal?: AbortSignal,
  ): Promise<void> {
    const { BattleEffects } = await this.load();
    if (signal?.aborted) {
      return;
    }
    const scene = new ShowdownScene(stage, BattleEffects, { calm: this.calmMotion() });
    scene.run(animation);
    scene.at(soundAt, () => this.sound.play(sound));
    await this.finish(scene.play(), signal);
  }

  private async finish(playback: Playback, signal?: AbortSignal): Promise<void> {
    signal?.addEventListener('abort', playback.cancel, { once: true });
    await playback.finished;
    signal?.removeEventListener('abort', playback.cancel);
  }
}

async function loadTables() {
  const [{ BattleEffects }, { BattleMoveAnims }] = await Promise.all([
    import('./showdown/anims'),
    import('./showdown/moves'),
  ]);
  return { BattleEffects, BattleMoveAnims };
}

function own(table: Record<string, AnimData>, id: string): AnimData | undefined {
  return Object.hasOwn(table, id) ? table[id] : undefined;
}
