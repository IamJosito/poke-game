import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { gsap } from 'gsap';
import { SoundEffect } from '../../sound/sound-effects';
import { SoundService } from '../../sound/sound.service';
import { FeedbackService } from '../Feedback/feedback.service';
import { CALM_MOTION, NO_MOTION } from '../reduced-motion';
import { DESIGN_MOVE_ANIMS, DESIGN_STATUS_ANIMS } from './design-anims';
import { ShowdownScene, Stage } from './scene';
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

/** The animations of a battle: those of the moves and statuses, the blow and the lowered stat */
@Injectable({ providedIn: 'root' })
export class BattleAnimationsService {
  private readonly document = inject(DOCUMENT);
  private readonly sound = inject(SoundService);
  private readonly feedback = inject(FeedbackService);
  private readonly calmMotion = inject(CALM_MOTION);
  private readonly noMotion = inject(NO_MOTION);
  private tables?: ReturnType<typeof loadTables>;

  /** Fetches the animations ahead of the first move, as they are heavy */
  load(): ReturnType<typeof loadTables> {
    return (this.tables ??= loadTables());
  }

  /** A move of `stage.attacker` on `stage.defender`. Resolves when it is over or aborted */
  async playMove(move: string, stage: Stage, signal?: AbortSignal): Promise<void> {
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

  /** Red arrows run down over a Pokémon whose stat drops */
  statDrop(root: HTMLElement, target: HTMLElement): Promise<void> {
    this.sound.play('statdown');
    if (this.noMotion()) {
      return Promise.resolve();
    }
    const bounds = root.getBoundingClientRect();
    const box = target.getBoundingClientRect();
    const zoom = bounds.width / (root.offsetWidth || bounds.width) || 1;
    const arrows = this.document.createElement('div');
    arrows.className = 'bt-arrows';
    arrows.setAttribute('aria-hidden', 'true');
    Object.assign(arrows.style, {
      position: 'absolute',
      pointerEvents: 'none',
      zIndex: '3',
      opacity: '0',
      left: `${(box.left - bounds.left) / zoom}px`,
      top: `${(box.top - bounds.top) / zoom}px`,
      width: `${box.width / zoom}px`,
      height: `${box.height / zoom}px`,
      backgroundColor: 'rgba(214, 54, 47, 0.35)',
      backgroundImage:
        'repeating-linear-gradient(180deg, rgba(255, 255, 255, 0) 0 18px, rgba(214, 54, 47, 0.85) 18px 24px, rgba(255, 255, 255, 0) 24px 30px)',
      borderRadius: '12px',
    });
    root.append(arrows);
    return new Promise((resolve) => {
      const timeline = gsap.timeline({
        onComplete: () => {
          arrows.remove();
          resolve();
        },
      });
      timeline.to(arrows, { opacity: 0.85, duration: 0.15 });
      if (!this.calmMotion()) {
        timeline.fromTo(
          arrows,
          { backgroundPositionY: '0px' },
          { backgroundPositionY: '60px', duration: 0.8, ease: 'none' },
          0,
        );
      }
      timeline.to(arrows, { opacity: 0, duration: 0.2 }, 0.8);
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
    const playback = scene.play();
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
