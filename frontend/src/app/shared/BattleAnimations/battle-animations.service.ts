import { DOCUMENT } from '@angular/common';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { gsap } from 'gsap';
import type { MoveSound } from '../../sound/move-sounds';
import { SoundService } from '../../sound/sound.service';
import { FeedbackService } from '../Feedback/feedback.service';
import { CALM_MOTION, NO_MOTION } from '../reduced-motion';
import type { PokemonType } from '../../models/pokemon-detail.model';
import type { ItemPart } from './item-animations';
import type { EffectId } from './own/effects';
import { OwnMove, withOver } from './own/frame';
import { ownAnimation, ownAnimations } from './own/moves';
import type { OwnField } from './own/own-field';
import type { Wait } from './own/own-scene';
import type { Stage } from './stage';

export type BattleStatus = 'brn' | 'psn' | 'tox' | 'slp' | 'par' | 'frz' | 'confused' | 'selfhit';

/** A status is seen when it is caught and each time it does something */
export type StatusMoment = 'start' | 'turn';
/** How a blow was */
export type BlowId = Extract<EffectId, `blow:${string}`>;
export type { EffectId };

/** The effect of each one: when it is caught and in its turn */
const STATUSES: Record<BattleStatus, Record<StatusMoment, EffectId>> = {
  brn: { start: 'start:burn', turn: 'turn:burn' },
  psn: { start: 'start:poison', turn: 'turn:poison' },
  tox: { start: 'start:bad-poison', turn: 'turn:bad-poison' },
  slp: { start: 'start:sleep', turn: 'turn:sleep' },
  par: { start: 'start:paralysis', turn: 'turn:paralysis' },
  frz: { start: 'start:freeze', turn: 'turn:freeze' },
  confused: { start: 'start:confusion', turn: 'turn:confusion' },
  selfhit: { start: 'turn:hurts-itself', turn: 'turn:hurts-itself' },
};

/** The sounds of a move when it lands: how the blow was is told over the last one */
const LANDINGS = new Set<MoveSound>([
  'blow',
  'heavyBlow',
  'cut',
  'bite',
  'punch',
  'sting',
  'impact',
  'explosion',
  'quake',
  'volley',
]);

/** How the device buzzes with a blow */
const BUZZES = { big: [25, 30, 40], small: [30] };
const BIG_BLOWS = new Set<MoveSound>(['criticalHit', 'superEffective']);

/** What takes the other Pokémon out of sight too until the next turn */
const TAKING_UP = new Set(['sky-drop:wait']);

/** Milliseconds a file is waited for: the battle goes on without the ones that do not arrive */
const PATIENCE = 3000;

/** Fetches what paints the own animations, which is not in the bundle of the battle */
export const OWN_SCENE_LOADER = new InjectionToken<() => Promise<typeof import('./own/own-scene')>>(
  'OWN_SCENE_LOADER',
  { providedIn: 'root', factory: () => () => import('./own/own-scene') },
);

/** Fetches the own effects of statuses, stats, HP and blows */
export const EFFECTS_LOADER = new InjectionToken<() => Promise<typeof import('./own/effects')>>(
  'EFFECTS_LOADER',
  { providedIn: 'root', factory: () => () => import('./own/effects') },
);

/** Fetches the animations of the abilities */
export const ABILITIES_LOADER = new InjectionToken<() => Promise<typeof import('./own/abilities')>>(
  'ABILITIES_LOADER',
  { providedIn: 'root', factory: () => () => import('./own/abilities') },
);

/** Fetches the animations of the items held */
export const ITEMS_LOADER = new InjectionToken<() => Promise<typeof import('./item-animations')>>(
  'ITEMS_LOADER',
  { providedIn: 'root', factory: () => () => import('./item-animations') },
);

/** The sounds of the items that go off */
const ITEM_SOUNDS: MoveSound[] = [
  'itemUse',
  'berryBite',
  'itemBreak',
  'healing',
  'statusHealed',
  'statRise',
  'statRiseHigh',
];

/** Fetches what paints the weather and the terrain */
export const OWN_FIELD_LOADER = new InjectionToken<() => Promise<typeof import('./own/own-field')>>(
  'OWN_FIELD_LOADER',
  { providedIn: 'root', factory: () => () => import('./own/own-field') },
);

/** What is linked to a part of a move with no picture in between */
export interface PartLinks {
  /** It is already on the scene: whatever was there can go */
  shown?: () => void;
  /** It has just ended, unless it was cut */
  over?: () => void;
  /** How the blow was, to be shown over it when it lands, and what is called if it is */
  blow?: BlowId;
  struck?: () => void;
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
  private readonly loadEffects = inject(EFFECTS_LOADER);
  private readonly loadAbilities = inject(ABILITIES_LOADER);
  private readonly loadField = inject(OWN_FIELD_LOADER);
  private readonly loadItems = inject(ITEMS_LOADER);

  /**
   * Fetches the own animations of the moves and abilities of a battle and the effects of any of
   * them, what paints them and their sounds, before they are used; with `items`, also those of the
   * items held.
   * One that has not arrived when it is played is fetched then
   */
  async prepare(
    moves: Iterable<string>,
    abilities: Iterable<string> = [],
    items = false,
  ): Promise<void> {
    // Asked for again by the first animation that needs it
    void this.loadScene().catch(() => undefined);
    if (items) {
      void this.loadItems().catch(() => undefined);
      this.sound.prepareMoves(ITEM_SOUNDS);
    }
    const [effects, known, ...animations] = await Promise.all([
      this.loadEffects().catch(() => undefined),
      Promise.all([...new Set(abilities)].map((ability) => this.ability(ability))),
      ...[...new Set(moves)].map((move) => ownAnimations(move)),
    ]);
    const all: OwnMove[] = [
      ...animations.flat(),
      ...Object.values(effects?.EFFECTS ?? {}),
      ...known.filter((animation) => animation !== null),
    ];
    this.sound.prepareMoves(new Set(all.flatMap(({ sounds }) => sounds.map(([, sound]) => sound))));
  }

  /** What shows the weather and the terrain of the scene, or nothing when its file does not come */
  async openField(root: HTMLElement): Promise<OwnField | null> {
    const file = await this.loadField().catch(() => null);
    return (
      file &&
      new file.OwnField(root, {
        still: this.noMotion,
        sound: (sound) => void this.sound.playMove(sound, gsap.globalTimeline.timeScale()),
        loop: (sound) => this.sound.playField(sound),
      })
    );
  }

  /**
   * A move of `stage.attacker` on `stage.defender`. How the blow was is shown over it when it lands.
   * Resolves when it is over or aborted, and tells whether the blow was shown: it is not when the
   * animation does not land. If its file does not arrive there is only the sound of the blow, which
   * then counts as shown, and the battle goes on
   */
  async playMove(
    move: string,
    stage: Stage,
    signal?: AbortSignal,
    blow?: BlowId,
  ): Promise<boolean> {
    const animation = await arrived(ownAnimation(move));
    let struck = false;
    const links = { blow, struck: () => (struck = true) };
    if (animation && (await this.playLanding(animation, stage, signal, links))) {
      return struck;
    }
    if (!signal?.aborted) {
      this.sound.play('hit');
    }
    return !!blow;
  }

  /**
   * An own animation: that of a move by its id, or that of one of its turns (`fire-spin:n`). Gives
   * false when there is none or it cannot be painted, as its files did not arrive
   */
  async playOwn(
    id: string,
    stage: Stage,
    signal?: AbortSignal,
    links: PartLinks = {},
  ): Promise<boolean> {
    const animation = await arrived(ownAnimation(id));
    return !!animation && this.playLanding(animation, stage, signal, links);
  }

  /** An own animation with how its blow was over it, if it is known and it lands */
  private async playLanding(
    animation: OwnMove,
    stage: Stage,
    signal: AbortSignal | undefined,
    { blow, struck, ...links }: PartLinks,
  ): Promise<boolean> {
    const lands = animation.sounds.filter(([, sound]) => LANDINGS.has(sound)).at(-1)?.[0];
    const over = blow && lands !== undefined && !this.noMotion() ? await this.own(blow) : null;
    if (!over) {
      return this.playAnimation(animation, stage, signal, links);
    }
    const [at, felt] = over.sounds[0];
    const whole = withOver(animation, over, Math.max(0, lands! - at));
    const seen = await this.playAnimation(whole, stage, signal, { ...links, felt });
    if (seen) {
      struck?.();
    }
    return seen;
  }

  /** An own effect. Gives false when it cannot be shown, as with `playOwn` */
  async playEffect(
    id: EffectId,
    stage: Stage,
    signal?: AbortSignal,
    links: Pick<PartLinks, 'shown' | 'over'> = {},
  ): Promise<boolean> {
    const animation = await this.own(id);
    const felt = id.startsWith('blow:') ? animation?.sounds[0][1] : undefined;
    return !!animation && this.playAnimation(animation, stage, signal, { ...links, felt });
  }

  /**
   * Leaves in front of `stage.attacker` the picture of an effect, which does not move, so it is also
   * seen without motion. Nothing when it cannot be painted
   */
  async stand(id: EffectId, stage: Stage): Promise<(() => Pick<Wait, 'stop'>) | null> {
    const animation = await this.own(id);
    const painter = animation && (await arrived(this.loadScene()));
    if (!painter) {
      return null;
    }
    return () =>
      this.drawnAgain(stage, () =>
        new painter.OwnScene(stage, animation, {
          calm: this.calmMotion(),
          sound: () => () => undefined,
          waiting: true,
          standing: true,
        }).stand(),
      );
  }

  /**
   * The animation of an ability, of `stage.attacker`. Gives false when it has none or it cannot be
   * shown, as with `playOwn`
   */
  async playAbility(
    id: string,
    stage: Stage,
    signal?: AbortSignal,
    links: Pick<PartLinks, 'over'> = {},
  ): Promise<boolean> {
    const animation = await arrived(this.ability(id));
    return !!animation && this.playAnimation(animation, stage, signal, links);
  }

  /**
   * What the item of `stage.attacker` does, in the colour of `type` and opened by `sound`. Gives
   * false when it cannot be shown, as with `playOwn`
   */
  async playItem(
    part: ItemPart,
    sound: MoveSound,
    stage: Stage,
    signal?: AbortSignal,
    type?: PokemonType | null,
    effect?: MoveSound,
  ): Promise<boolean> {
    const file = await arrived(this.loadItems());
    return (
      !!file && this.playAnimation(file.itemAnimation(part, sound, type, effect), stage, signal)
    );
  }

  /** Only the sound of an item, for those that are not seen */
  soundItem(sound: MoveSound): void {
    this.sound.playMove(sound, gsap.globalTimeline.timeScale());
  }

  private async ability(id: string): Promise<OwnMove | null> {
    const abilities: Record<string, OwnMove> =
      (await this.loadAbilities().catch(() => null))?.ABILITIES ?? {};
    return Object.hasOwn(abilities, id) ? abilities[id] : null;
  }

  private async own(id: EffectId): Promise<OwnMove | null> {
    const file = await arrived(this.loadEffects());
    return file?.EFFECTS[id] ?? null;
  }

  /** `felt` is the sound the device buzzes with */
  private async playAnimation(
    animation: OwnMove,
    stage: Stage,
    signal?: AbortSignal,
    { shown, over, felt }: Pick<PartLinks, 'shown' | 'over'> & { felt?: MoveSound } = {},
  ): Promise<boolean> {
    if (signal?.aborted) {
      return true;
    }
    const buzz = (sound: MoveSound) =>
      this.feedback.vibrate(BIG_BLOWS.has(sound) ? BUZZES.big : BUZZES.small);
    if (this.noMotion()) {
      if (felt) {
        buzz(felt);
      }
      // The blow is told right after: only the launch of the move is heard
      const stop = this.sound.playMove(animation.sounds[0][1], gsap.globalTimeline.timeScale());
      signal?.addEventListener('abort', stop, { once: true });
      return true;
    }
    const painter = await arrived(this.loadScene());
    if (!painter) {
      return false;
    }
    if (!signal?.aborted) {
      const scene = new painter.OwnScene(stage, animation, {
        calm: this.calmMotion(),
        sound: (sound) => {
          if (sound === felt) {
            buzz(sound);
          }
          return this.sound.playMove(sound, gsap.globalTimeline.timeScale());
        },
      });
      const playback = scene.play(over);
      shown?.();
      signal?.addEventListener('abort', playback.cancel, { once: true });
      await playback.finished;
      signal?.removeEventListener('abort', playback.cancel);
    }
    return true;
  }

  /**
   * Gets ready what is seen between two turns of a move (`dive:wait`), which goes on until it is
   * stopped once the function given is called. Nothing when there is none or nothing moves
   */
  async prepareWait(id: string, stage: Stage): Promise<(() => Wait) | null> {
    const animation = await arrived(ownAnimation(id));
    const painter = animation && !this.noMotion() && (await arrived(this.loadScene()));
    if (!painter) {
      return null;
    }
    const start = () =>
      new painter.OwnScene(stage, animation, {
        calm: this.calmMotion(),
        sound: () => () => undefined,
        waiting: true,
        both: TAKING_UP.has(id),
      }).loop();
    return () => {
      let current: Wait;
      const drawn = this.drawnAgain(stage, () => (current = start()));
      return {
        settled: () => {
          drawn.settle();
          return current.settled();
        },
        stop: drawn.stop,
      };
    };
  }

  /** The player may take long to choose, and turn the phone meanwhile: what waits starts again then */
  private drawnAgain(stage: Stage, start: () => Pick<Wait, 'stop'>) {
    let current = start();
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
      settle: () => observer?.disconnect(),
      stop: () => {
        observer?.disconnect();
        current.stop();
      },
    };
  }

  /**
   * What a status does to `stage.attacker`, the one suffering it, with the damage it takes. Tells
   * whether it is seen: without its file it is only heard
   */
  async playStatus(
    status: BattleStatus,
    stage: Stage,
    signal?: AbortSignal,
    moment: StatusMoment = 'start',
  ): Promise<boolean> {
    const seen = await this.playEffect(STATUSES[status][moment], stage, signal);
    // The blow of the one that hurts itself is heard with its damage
    if (!seen && status !== 'selfhit') {
      this.sound.play('hit');
    }
    return seen;
  }

  /** A Pokémon is hit: it blinks and trembles, and sparks fly. `power` above 1 is a big blow */
  hit(root: HTMLElement, target: HTMLElement, power = 1): Promise<void> {
    this.sound.play('hit');
    this.feedback.vibrate(power > 1 ? BUZZES.big : BUZZES.small);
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
}

/** What a file brings, or nothing when it fails or takes too long */
function arrived<T>(file: Promise<T>): Promise<T | null> {
  return new Promise((resolve) => {
    const late = setTimeout(() => resolve(null), PATIENCE);
    void file
      .catch(() => null)
      .then((brought) => {
        clearTimeout(late);
        resolve(brought);
      });
  });
}
