import { CampGrowth } from '../models/camp.model';
import { computed, inject, Injectable, signal, WritableSignal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { gsap } from 'gsap';
import { heldItem, loadHeldItems } from '../catalog/held-items';
import { CommonCatalog, loadCommonCatalog } from '../catalog/pokedex-catalog';
import { TranslationKey, TranslationParams } from '../i18n/translations';
import {
  Battle,
  BattleEvent,
  BattleMember,
  BarrierId,
  Barriers,
  BattleStat,
  DamageSource,
  BattleCatch,
  EatenBerry,
  FieldState,
  Hazards,
  Lasting,
  LastingId,
  MessageKey,
  RoomId,
  SideId,
  StatusId,
  TerrainId,
  TurnResponse,
  WeatherId,
  WonItem,
} from '../models/battle.model';
import { GymWin } from '../models/gym.model';
import { CaughtItem } from '../models/capture.model';
import { PokemonType } from '../models/pokemon-detail.model';
import { BALLS } from '../Minigames/CircleCatch/balls/ball-catalog';
import { rarityOf } from '../Minigames/rarity';
import { CELEBRATIONS } from '../Minigames/RoundEnd/victory-animator';
import { captureRateOf } from '../Minigames/wild-weights';
import { ImagePreloaderService } from '../services/image-preloader.service';
import { LanguageService } from '../services/language.service';
import {
  BattleAnimationsService,
  BattleStatus,
  BlowId,
  EffectId,
  StatusMoment,
} from '../shared/BattleAnimations/battle-animations.service';
import type { ItemPart } from '../shared/BattleAnimations/item-animations';
import { Stage } from '../shared/BattleAnimations/stage';
import { PageClock } from '../shared/Standby/page-clock';
import { CONFETTI } from '../shared/Feedback/effects-tokens';
import { FeedbackService, FloatTone, screenOrigin } from '../shared/Feedback/feedback.service';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { CALM_MOTION } from '../shared/reduced-motion';
import { MoneyEffectsService } from '../shared/Wallet/money-effects.service';
import type { MoveSound } from '../sound/move-sounds';
import { Music } from '../sound/music';
import { SoundEffect } from '../sound/sound-effects';
import { SoundService } from '../sound/sound.service';
import { shinySpriteUrl, spriteUrl } from '../transformer/pokemon.transformer';
import { BattleStore } from '../store/battle.store';
import { AbilityBanner } from './ability-banner';
import { shownBy } from './ability-shows';
import { bezier } from './bezier';
import { ItemState } from './hp-box';
import { ItemBanner } from './item-banner';
import { FATES, GAINED, showOf, sticksTo } from './item-shows';
import {
  battleSprite,
  BerryView,
  EvolutionView,
  GymView,
  expPercent,
  leavingText,
  ResultView,
  spriteOf,
  STAT_NAMES,
  statRows,
  StatsView,
  TeamExperienceRow,
  STATUS_STYLES,
  WildView,
} from './battle-view';
import { MoveTurns } from './move-turns';
import {
  BATTLE_SCENE,
  leaderName,
  npcName,
  presentationOf,
  TrainerPresentation,
  trainerText,
} from './trainer-presentation';
import { pageCenter } from '../shared/page-zoom';

export type BattleMenu = 'none' | 'main' | 'moves' | 'over';

/** Thrown to drop a sequence when the screen is gone */
const STOP = Symbol('stop');
const TYPE_MS = 24;
const READ_MS = 520;
export const COINS = 7;
const SIDES: SideId[] = ['PLAYER', 'RIVAL'];
const STRUGGLE = 'struggle';

/** How long the banner of an ability or an item stays, at x1 */
const BANNER_MS = 3000;
/** How long a weather or a terrain takes to fade away, at x1 */
const FADE_MS = 3000;
/**
 * How a trainer leaves and the Pokémon come out: the times (in seconds, at x1), the curves and how
 * far everything moves, on a wide screen and on a phone, are those of the design
 */
const LEAVE_S = 0.72;
const RIVAL_OUT_S = 1.18;
const OWN_OUT_S = 1.1;
const LEAVE_EASE = bezier(0.5, 0, 0.8, 0.5);
const ARC_EASE = bezier(0.42, 0, 1, 1);
const POP_EASE = bezier(0.2, 1.4, 0.4, 1);
const EASE_OUT = bezier(0, 0, 0.58, 1);
const FAR = {
  wide: { trainer: 460, hand: [-14, -116], top: [-26, -190], own: -260 },
  phone: { trainer: 230, hand: [-8, -58], top: [-14, -96], own: -120 },
};
/** Abilities no species has yet, so the catalog does not name them */
const UNCATALOGED = [
  'drizzle',
  'sand-stream',
  'snow-warning',
  'primordial-sea',
  'desolate-land',
  'delta-stream',
  'electric-surge',
  'grassy-surge',
  'misty-surge',
  'psychic-surge',
  'simple',
];

/** A weather, a terrain or a room on screen: `starting` when it is seen coming, and `ending` as it goes away */
export type FieldView<T extends string> = FieldState<T> & {
  starting?: boolean;
  ending?: boolean;
};

/** What the messages about the moves of a turn show on their Pokémon */
const MESSAGE_EFFECTS: Partial<Record<MessageKey, EffectId>> = {
  FLINCHED: 'turn:flinch',
  INFATUATED: 'start:love',
  IMMOBILIZED_BY_LOVE: 'turn:love',
  ENDURED: 'blow:endured',
  SHIELDED: 'barrier:protect',
  QUICK_GUARD_HELD: 'barrier:protect',
  WIDE_GUARD_HELD: 'barrier:protect',
  CRAFTY_SHIELD_HELD: 'barrier:protect',
  MAT_BLOCK_HELD: 'barrier:protect',
  FELL_FOR_FEINT: 'barrier:ends',
  GUARD_BROKEN: 'barrier:ends',
  CANNOT_LEAVE: 'lasting:held',
  NEITHER_LEAVES: 'lasting:held',
  BOND_TAKES: 'lasting:destiny-bond',
  DISABLED_STOPS: 'lasting:blocked',
  TAUNT_STOPS: 'lasting:blocked',
  SEAL_STOPS: 'lasting:blocked',
  NO_PP_LEFT: 'lasting:blocked',
  SILENCE_STOPS: 'lasting:blocked',
  HEAL_BLOCK_STOPS: 'lasting:blocked',
  MAGNET_RISE_ENDED: 'lasting:grounded',
  LIFT_ENDED: 'lasting:grounded',
};

/** What a move leaves on its target as it is told, with the turns it lasts if they are counted */
const LEAVES: Partial<Record<MessageKey, Lasting>> = {
  SALTED: { id: 'SALT_CURE' },
  SYRUPED: { id: 'SYRUP_BOMB', turns: 3 },
  SILENCED: { id: 'THROAT_CHOP', turns: 2 },
  HEAL_BLOCKED: { id: 'HEAL_BLOCK', turns: 2 },
  INFATUATED: { id: 'ATTRACT' },
  TORMENTED: { id: 'TORMENT' },
  NIGHTMARE_STARTED: { id: 'NIGHTMARE' },
  OCTOLOCKED: { id: 'OCTOLOCK' },
  CANNOT_LEAVE: { id: 'HELD' },
  NO_RETREAT: { id: 'NO_RETREAT' },
  IDENTIFIED: { id: 'FORESIGHT' },
  EYED: { id: 'MIRACLE_EYE' },
  TARRED: { id: 'TAR_SHOT' },
  LIFTED: { id: 'TELEKINESIS', turns: 3 },
  LOCKED_ON: { id: 'LOCK_ON' },
  GRUDGE_READY: { id: 'GRUDGE' },
  ELECTRIFIED: { id: 'ELECTRIFY' },
  POWDERED: { id: 'POWDER' },
  WEIGHT_LOST: { id: 'AUTOTOMIZE' },
};

/** What goes away as it is told */
const ENDS: Partial<Record<MessageKey, LastingId>> = {
  HEAL_BLOCK_ENDED: 'HEAL_BLOCK',
  LIFT_ENDED: 'TELEKINESIS',
  POWDER_EXPLODED: 'POWDER',
};

/** What only lasts while the one in front is there */
const TIED: LastingId[] = ['ATTRACT', 'HELD', 'OCTOLOCK', 'LOCK_ON', 'SYRUP_BOMB'];

/** How a barrier stops something; Tailwind stops nothing */
const HOLDS: Partial<Record<BarrierId, EffectId>> = {
  reflect: 'barrier:reflect',
  'light-screen': 'barrier:light-screen',
  safeguard: 'barrier:safeguard',
  mist: 'barrier:mist',
  'aurora-veil': 'barrier:aurora-veil',
};

/** The statuses that go away in their own way */
const CURES: Partial<Record<StatusId, EffectId>> = { SLEEP: 'cure:sleep', FREEZE: 'cure:freeze' };

/** The HP lost to something other than a move, a status or what traps it */
const HURTS: Partial<Record<DamageSource, EffectId>> = {
  RECOIL: 'hp:recoil',
  CRASH: 'hp:recoil',
  SANDSTORM: 'hp:sandstorm',
  HAIL: 'hp:hail',
  SPIKES: 'hazard:spikes',
  STEALTH_ROCK: 'hazard:stealth-rock',
  LEECH_SEED: 'lasting:leech-seed',
  CURSE: 'lasting:curse',
};

/** What gives HP back by itself at the end of a turn, and what is said of it */
const RECOVERIES = {
  GRASSY_TERRAIN: { effect: 'hp:grassy', said: 'battle.grassyHealed' },
  AQUA_RING: { effect: 'lasting:aqua-ring', said: 'battle.aquaRingHealed' },
  INGRAIN: { effect: 'lasting:ingrain', said: 'battle.ingrainHealed' },
} as const satisfies Record<string, { effect: EffectId; said: TranslationKey }>;

/** Already seen with what causes it, so only the HP goes */
const SHOWN_BEFORE: DamageSource[] = [
  'SELF_DESTRUCT',
  'SACRIFICE',
  'DESTINY_BOND',
  'PERISH_SONG',
  'PAIN_SPLIT',
];

/** What is said of the HP lost to each thing; the rest is told by other events */
const HURT_TEXTS = {
  RECOIL: 'battle.recoil',
  CRASH: 'battle.crashed',
  TRAP: 'battle.trapHurts',
  ABILITY: 'battle.abilityHurts',
  SANDSTORM: 'battle.sandstormHurts',
  HAIL: 'battle.hailHurts',
  SPIKES: 'battle.spikesHurt',
  STEALTH_ROCK: 'battle.stealthRockHurts',
  LEECH_SEED: 'battle.leechSeedHurts',
  CURSE: 'battle.curseHurts',
  SALT_CURE: 'battle.saltHurts',
  ITEM: 'battle.itemHurts',
  SPIKY_SHIELD: 'battle.thornsHurt',
  NIGHTMARE: 'battle.nightmareHurts',
} as const satisfies Partial<Record<DamageSource, TranslationKey>>;

/** What is said of an item along with the stat it raises */
const RAISES: TranslationKey[] = ['battleItems.raises', 'battleItems.raisesHigh'];

const MAX_LEVEL = 100;
/** How long the panel of experience stays once its bars are full, at x1 */
const TEAM_READ_MS = 1200;

type EventOf<T extends BattleEvent['type']> = Extract<BattleEvent, { type: T }>;

/**
 * Plays the battle on screen: it holds what is shown, which only changes as the events of the
 * server are told one by one, with the sequences of the design. Nothing can be skipped.
 */
@Injectable()
export class BattleDirector {
  private readonly document = inject(DOCUMENT);
  private readonly language = inject(LanguageService);
  private readonly images = inject(ImagePreloaderService);
  private readonly animations = inject(BattleAnimationsService);
  private readonly feedback = inject(FeedbackService);
  private readonly money = inject(MoneyEffectsService);
  private readonly sound = inject(SoundService);
  private readonly confetti = inject(CONFETTI);
  private readonly calm = inject(CALM_MOTION);
  private readonly store = inject(BattleStore);
  private readonly clock = inject(PageClock);
  private readonly phone = inject(PHONE_SCREEN);

  readonly shown = signal<Battle | null>(null);
  readonly message = signal('');
  readonly menu = signal<BattleMenu>('none');
  readonly party = signal(false);
  readonly busy = signal(true);
  /** Whose changes of stats are being looked at */
  readonly panel = signal<SideId | null>(null);
  /** The player may look at things: it is their turn, and nobody has to come out */
  readonly free = computed(() => !this.busy() && ['main', 'moves'].includes(this.menu()));
  readonly exp = signal(0);
  readonly stats = signal<StatsView | null>(null);
  /** The whole team, while what each one gets of a beaten rival goes up */
  readonly teamExperience = signal<TeamExperienceRow[] | null>(null);
  readonly result = signal<ResultView | null>(null);
  readonly evolution = signal<EvolutionView | null>(null);
  /** Under the message, while it is there */
  readonly hint = signal('');
  /** The ball the wild one has got out of, or that has `missed` it, while it is told */
  readonly brokeOut = signal<{ ball: string; missed: boolean; returned: boolean } | null>(null);
  /** Who is being introduced, until their Pokémon is out */
  readonly trainer = signal<TrainerPresentation | null>(null);
  /** The trainer is there until the player goes on, with no hurry */
  readonly waiting = signal(false);
  /** The Pokémon are not there yet, not even for those who cannot see the scene */
  readonly alone = signal(false);
  readonly scene = signal(BATTLE_SCENE);
  /** What a healing move gives back, told over the box of HP while it fills */
  readonly heal = signal<{ side: SideId; amount: number } | null>(null);
  readonly catalog = signal<CommonCatalog | null>(null);
  /** The abilities being announced, one per side at most */
  readonly banners = signal<AbilityBanner[]>([]);
  /** The item being announced, and whose it is while it goes off */
  readonly itemBanner = signal<ItemBanner | null>(null);
  readonly actingItem = signal<{ side: SideId; state: ItemState } | null>(null);
  readonly weather = signal<FieldView<WeatherId> | null>(null);
  readonly terrain = signal<FieldView<TerrainId> | null>(null);
  readonly rooms = signal<FieldView<RoomId>[]>([]);
  /** The move whose card is being shown */
  readonly viewed = signal<string | null>(null);
  names = new Map<number, string>();

  private root!: HTMLElement;
  private render: () => void = () => undefined;
  private readonly abort = new AbortController();
  private typing: () => void = () => undefined;
  private typed: () => void = () => undefined;
  /** Ends the wait of the introduction */
  private goOn: () => void = () => undefined;
  private floats = 0;
  private gained = 0;
  private releaseMusic: (() => void) | null = null;
  private bannerId = 0;
  /** The move that holds the Pokémon of each side, as Wrap does; unknown after a reload */
  private readonly traps: Partial<Record<SideId, string>> = {};
  /** The last move each side has used */
  private readonly used: Partial<Record<SideId, string>> = {};
  /** Whether how the next blow is has already been seen with its move */
  private struck = false;
  /** Whether the ball of this turn did not touch the wild one, which only the throw knows */
  private missed = false;
  /** Whether how the last blow was has been seen, and heard, with an own effect */
  private ownBlow = false;
  /** What has already been seen with the animation of the ability that causes it */
  private readonly seen = new WeakSet<BattleEvent>();
  private readonly timers = new Set<() => void>();
  /** The Substitutes on the scene */
  private readonly dolls: Partial<Record<SideId, { stop: () => void }>> = {};
  /** The moves that take several turns */
  private readonly turns = new MoveTurns(
    this.animations,
    (side) => this.stage(side),
    this.abort.signal,
  );

  attach(root: HTMLElement, render: () => void): void {
    this.root = root;
    this.render = render;
  }

  destroy(): void {
    this.abort.abort();
    this.goOn();
    this.turns.clear();
    SIDES.forEach((side) => this.takeDoll(side));
    this.typing();
    this.timers.forEach((cancel) => cancel());
    this.stopMusic();
    if (this.root) {
      gsap.killTweensOf(this.root.querySelectorAll('*'));
    }
  }

  /** The one it is known by on the battlefield, which with an Illusion is not its own */
  name(member: BattleMember): string {
    return this.trueName(member.disguise ?? member);
  }

  /** Its own one, for what only the player sees */
  trueName({ nickname, pokemonId }: Pick<BattleMember, 'nickname' | 'pokemonId'>): string {
    return (nickname || this.species(pokemonId)).toLocaleUpperCase();
  }

  /** What the battle asks while it waits, which tells when Teleport has nobody to change to */
  askForAction(): string {
    const { moves } = this.active('PLAYER');
    const cornered =
      moves.every(({ disabled }) => disabled) &&
      moves.some(({ id, pp, block }) => id === 'teleport' && pp > 0 && !block);
    const name = this.sideName('PLAYER');
    const rival = this.active('RIVAL');
    if (!cornered && this.store.gentleHit() && rival.hp === 1) {
      return this.text('battle.heldAtOne', { rival: this.name(rival), name });
    }
    return this.text(cornered ? 'battle.cornered' : 'battle.ask', { name });
  }

  /** Asks again, if it is asking, as what it says has changed */
  askAgain(): void {
    if (!this.busy() && this.menu() !== 'none' && this.shown()?.phase === 'CHOOSING') {
      this.tellAtOnce(this.askForAction());
    }
  }

  openMoves(): void {
    if (!this.busy()) {
      this.menu.set('moves');
    }
  }

  back(): void {
    this.menu.set('main');
  }

  openParty(): void {
    if (!this.busy()) {
      this.party.set(true);
      this.tellAtOnce(this.text('battle.choose'));
    }
  }

  /** It costs no turn */
  openStats(side: SideId): void {
    if (this.free()) {
      this.panel.set(side);
    }
  }

  closeParty(): void {
    this.party.set(false);
    this.tellAtOnce(this.askForAction());
  }

  /** «Continue»: the trainer leaves and the battle begins */
  proceed(): void {
    this.goOn();
  }

  /** The two Pokémon come out, each with its ball, box and HP. A trainer is introduced before */
  async intro(battle: Battle): Promise<void> {
    this.turns.clear();
    SIDES.forEach((side) => this.takeDoll(side));
    this.gained = 0;
    this.busy.set(true);
    this.menu.set('none');
    this.party.set(false);
    this.panel.set(null);
    this.result.set(null);
    this.stats.set(null);
    this.teamExperience.set(null);
    this.evolution.set(null);
    this.heal.set(null);
    this.hint.set('');
    this.brokeOut.set(null);
    this.banners.set([]);
    this.itemBanner.set(null);
    this.actingItem.set(null);
    this.weather.set(null);
    this.terrain.set(null);
    this.rooms.set([]);
    this.message.set('');
    const presented = presentationOf(battle, this.language);
    this.trainerGone();
    this.alone.set(!!presented);
    this.scene.set(presented?.scene ?? BATTLE_SCENE);
    const wild = !battle.trainer && !battle.friend;
    const player = battle.player.members[battle.player.active];
    // What the entry abilities changed is shown as their events are told
    this.shown.set(beforeEntry(battle));
    this.exp.set(expPercent(player.experience, player.experienceToNext));
    this.stopMusic();
    this.releaseMusic = this.sound.holdMusic(musicOf(battle));
    await this.guard(async () => {
      this.catalog.set(await loadCommonCatalog());
      this.check();
      this.trainer.set(presented);
      this.render();
      this.resetSide('PLAYER');
      this.resetSide('RIVAL');
      this.hide(['foe', 'me', 'foebox', 'mebox']);
      const sprites = this.bring(SIDES.map((side) => this.lookOf(side)));
      sprites.catch(ignoreStop);
      const top = this.el('wipeT');
      const bottom = this.el('wipeB');
      this.play('whoosh');
      await this.go(
        gsap
          .timeline()
          .set([top, bottom], { y: 0, yPercent: 0, opacity: 1 })
          .to(top, { yPercent: -100, duration: 0.5, ease: 'power3.inOut' }, 0.15)
          .to(bottom, { yPercent: 100, duration: 0.5, ease: 'power3.inOut' }, 0.15),
      );
      const rival = this.sideName('RIVAL');
      if (wild) {
        await sprites;
        const image = this.image('RIVAL');
        gsap.set(image, { scale: 1, x: 380, filter: 'brightness(0.15)' });
        await this.go(
          gsap
            .timeline()
            .to(image, { x: 0, duration: this.calm() ? 0.01 : 0.6, ease: 'power2.out' })
            .to(image, { filter: 'brightness(1)', duration: 0.35 })
            .call(() => {
              this.feedback.sparks(image, ['#ffffff', '#fff6a0'], 22, 'star');
              this.play('appear');
            }),
        );
        void this.slideBox('foebox', -340).catch(ignoreStop);
        await this.say('battle.wild', { name: rival });
      } else if (presented) {
        await this.introduce(presented);
        await sprites;
        await this.leaveAndSendOut(this.trainerName());
      } else {
        const trainer = this.trainerName();
        await this.say(this.versus('challenge'), { trainer });
        await this.sendOut('RIVAL', this.say(this.versus('sentOut'), { trainer, name: rival }));
      }
      if (!presented) {
        await this.sendOut('PLAYER', this.say('battle.go', { name: this.name(player) }));
      }
      const asked = await this.tellAll({ events: battle.events ?? [], battle });
      this.shown.set(battle);
      this.syncField(battle);
      await this.ready(asked);
    });
  }

  /** A battle gone on with after a reload: as it was, with no entrance */
  async resume(battle: Battle, gained: number): Promise<void> {
    this.turns.clear();
    this.trainerGone();
    this.scene.set(presentationOf(battle, this.language)?.scene ?? BATTLE_SCENE);
    this.gained = gained;
    this.busy.set(true);
    const player = battle.player.members[battle.player.active];
    this.shown.set(battle);
    this.syncField(battle);
    this.exp.set(expPercent(player.experience, player.experienceToNext));
    this.stopMusic();
    this.releaseMusic = this.sound.holdMusic(musicOf(battle));
    await this.guard(async () => {
      this.catalog.set(await loadCommonCatalog());
      this.check();
      this.render();
      if (battle.phase === 'ENDED') {
        this.stopMusic();
        await this.finish({ events: [], battle }, null, []);
        return;
      }
      await this.hold(Promise.all(SIDES.map((side) => this.asItWas(side))));
      await this.ready();
    });
  }

  /** Tells the events of a turn over what is shown; a ball thrown in it may have [missed] */
  async playTurn(answer: TurnResponse, missed = false): Promise<void> {
    this.missed = missed;
    this.busy.set(true);
    this.menu.set('none');
    this.party.set(false);
    this.panel.set(null);
    await this.guard(async () => {
      const { events, battle } = answer;
      // The evolutions are told after the result, as in the games
      const evolutions = events.filter((event) => event.type === 'evolution');
      const rewards = events.find((event) => event.type === 'rewards') ?? null;
      evolutions.forEach((event) => void this.fetch(this.evolutionImages(event)));
      const asked = await this.tellAll(answer);
      if (battle.phase === 'ENDED') {
        this.turns.clear();
        this.stopMusic();
        if (battle.forfeit) {
          await (battle.forfeit === 'RIVAL'
            ? this.say('friendBattle.forfeited', { name: this.trainerName() })
            : this.say('friendBattle.youForfeited'));
        }
        await this.finish(answer, rewards, evolutions);
        return;
      }
      await this.hold(this.turns.calmDown());
      // The server is what counts: whatever the events did not tell is taken from it
      this.shown.set(battle);
      this.syncField(battle);
      SIDES.filter((side) => !this.active(side).substitute).forEach((side) => this.takeDoll(side));
      await this.ready(asked);
    });
  }

  /**
   * Tells the events one by one, leaving the evolutions and the rewards for the end of the battle.
   * Gives what to ask next when the Pokémon of the player transformed
   */
  private async tellAll(answer: TurnResponse): Promise<string | undefined> {
    const { events, battle } = answer;
    let transformed: EventOf<'transform'> | null = null;
    for (let index = 0; index < events.length; index++) {
      const event = events[index];
      if (event.type !== 'evolution' && event.type !== 'rewards') {
        if (event.type === 'transform' && event.side === 'PLAYER') {
          transformed = event;
        }
        index += await this.tell(event, events.slice(index + 1), answer);
      }
    }
    // It may have left the battle, or fainted, after transforming
    if (!transformed || !battle.player.members[battle.player.active].transformedInto) {
      return undefined;
    }
    return this.text('battle.transformedAsk', {
      name: this.name(battle.player.members[battle.player.active]),
      rival: this.species(transformed.pokemonId).toLocaleUpperCase(),
    });
  }

  /** The menu comes back and the battle waits for the player, or for who comes out */
  async ready(asked?: string): Promise<void> {
    if (this.shown()!.choosing === false) {
      this.waitForFriend();
      return;
    }
    if (this.shown()!.phase === 'REPLACING') {
      this.askReplacement();
      return;
    }
    // Whoever can choose is not in the middle of a move
    this.turns.leave('PLAYER');
    this.menu.set('main');
    // The options can be used as soon as they are there, while the question is still being written
    this.busy.set(false);
    this.render();
    await Promise.all([this.popMenu(), this.type(asked ?? this.askForAction())]);
  }

  /** The friend has something to choose, and the player does not or has done it already */
  waitForFriend(): void {
    this.busy.set(true);
    this.menu.set('none');
    this.party.set(false);
    this.panel.set(null);
    this.tellAtOnce(this.text('friends.waitingFor', { name: this.trainerName() }));
  }

  /**
   * After a fainted one, or after a move or an item that makes it leave, or a Revival Blessing, which
   * leave its moves behind the team
   */
  private askReplacement(): void {
    const active = this.active('PLAYER');
    const leaving = active.hp > 0;
    const team = this.shown()!.player;
    this.menu.set(leaving ? 'moves' : 'none');
    this.party.set(true);
    this.message.set(
      leaving
        ? this.text(team.reviving ? 'battle.reviving' : leavingText(team), {
            name: this.sideName('PLAYER'),
            move: team.leavingWith ? this.moveName(team.leavingWith) : '',
          })
        : this.text('battle.choose'),
    );
    this.busy.set(false);
  }

  /** Who is fought, as the titles say it: in the messages a leader is not in capitals */
  trainerLabel(): string {
    const battle = this.shown();
    return battle?.leader ? npcName(battle, this.language)! : this.trainerName();
  }

  private trainerName(): string {
    const battle = this.shown();
    if (!battle?.trainer) {
      return battle?.friend ?? '';
    }
    if (battle.leader) {
      return leaderName(battle.leader, this.language);
    }
    return npcName(battle, this.language) ?? this.text(`battleTrainers.${battle.trainer}`);
  }

  /** What is said of who is fought, as a friend is called by their name */
  private versus<T extends 'challenge' | 'sentOut' | 'withdraws' | 'beaten'>(key: T) {
    const battle = this.shown();
    return battle?.friend ? (`friendBattle.${key}` as const) : trainerText(battle, key);
  }

  private moveName(id: string): string {
    // It is not in the catalog: no species learns it
    if (id === STRUGGLE) {
      return this.text('battle.struggle').toLocaleUpperCase();
    }
    const move = this.catalog()?.moves[id];
    return (move?.[this.language.language()] ?? id.replaceAll('-', ' ')).toLocaleUpperCase();
  }

  /** Plays one event, and tells how many of the following ones it also told */
  private async tell(
    event: BattleEvent,
    rest: BattleEvent[],
    answer: TurnResponse,
  ): Promise<number> {
    this.turns.follow(event);
    switch (event.type) {
      case 'move':
        return this.useMove(event, rest);
      case 'ability':
        return this.useAbility(event, rest);
      case 'item':
        return this.useItem(event, rest);
      case 'itemMoved':
        await this.moveItem(event);
        return 0;
      case 'weather':
        await this.field(this.weather, event);
        return 0;
      case 'terrain':
        await this.field(this.terrain, event);
        return 0;
      case 'barrier':
        return this.barrier(event, rest);
      case 'hazard':
        return this.hazard(event, rest);
      case 'room':
        await this.room(event);
        return 0;
      case 'boost':
        this.boost(event);
        return 0;
      case 'damage':
        await this.damage(event, rest);
        return 0;
      case 'heal':
        await this.healed(event);
        return 0;
      case 'critical':
        this.float(this.el(this.boxOf(event.side)), this.text('battle.floatCritical'), 'red', 26);
        await this.say('battle.critical');
        return 0;
      case 'effectiveness':
        if (event.multiplier > 1) {
          if (!this.ownBlow) {
            this.play('rayo');
          }
          await this.say('battle.superEffective');
        } else {
          await this.say('battle.notVeryEffective');
        }
        return 0;
      case 'statusApplied':
        await this.statusApplied(event);
        return 0;
      case 'statusActive':
        return this.statusActive(event, rest);
      case 'statusCured':
        this.patch(
          event.side,
          event.status === 'CONFUSION' ? { confused: false } : { status: null },
        );
        this.drop(event.side, ['NIGHTMARE']);
        if (
          !this.seen.has(event) &&
          !(await this.playEffect(CURES[event.status] ?? 'cure:status', event.side))
        ) {
          this.play('statup');
        }
        await this.say(`battleStatusOff.${event.status}`, { name: this.sideName(event.side) });
        return 0;
      case 'message':
        return this.tellMessage(event, rest);
      case 'statChange':
        await this.statChange(event);
        return 0;
      case 'stages':
        this.patch(event.side, { stages: event.stages });
        return 0;
      case 'fainted':
        await this.fainted(event, rest, answer.battle);
        return 0;
      case 'transform':
        await this.transform(event);
        return 0;
      case 'form':
        await this.changeForm(event);
        return 0;
      case 'unmasked':
        await this.unmask(event);
        return 0;
      case 'switch':
        await this.switch(event);
        return 0;
      case 'substitute':
        await this.substitute(event);
        return 0;
      case 'revived':
        await this.revived(event);
        return 0;
      case 'ball':
        await this.ballThrown(event);
        return 0;
      case 'experience':
        return this.gainExperience(event, rest, answer.battle);
      case 'levelUp':
        await this.levelUp(event, answer.battle);
        return 0;
      default:
        return 0;
    }
  }

  private async useMove(event: EventOf<'move'>, after: BattleEvent[]): Promise<number> {
    const { side, move, called } = event;
    const user = this.active(side);
    this.used[side] = move;
    this.struck = false;
    void this.turns.settled(side);
    this.patch(side, {
      moves: user.moves.map((slot) =>
        slot.id === move && !called ? { ...slot, pp: Math.max(0, slot.pp - 1) } : slot,
      ),
    });
    await this.say('battle.used', { name: this.name(user), move: this.moveName(move) });
    // What its own item does to the move is seen before the move itself, and so is what it throws
    let told = 0;
    for (let own = after[0]; ownItem(own, side); own = after[told]) {
      if (own.type === 'itemMoved') {
        await this.moveItem(own);
        told++;
      } else {
        told += 1 + (await this.useItem(own, after.slice(told + 1)));
      }
    }
    // It takes the type of the move before using it, and then it may miss
    const [ability, change] = after.slice(told);
    if (ability?.type === 'ability' && ability.ability === 'protean' && ability.side === side) {
      await this.useAbility(ability, [change]);
      await this.tellMessage(change as EventOf<'message'>, []);
      told += 2;
    }
    const rest = after.slice(told);
    if (rest[0]?.type === 'message' && rest[0].key === 'POWDER_EXPLODED') {
      // It blows up before it gets to use it
      return told;
    }
    if (rest[0]?.type !== 'miss') {
      const sunny = ['sun', 'extremeSun'].includes(this.weather()?.id ?? '');
      const blow = this.blowOn(this.other(side), rest);
      this.struck = await this.hold(this.turns.play(side, move, rest[0], sunny, blow));
      return told;
    }
    if (this.catalog()?.moves[move]?.cls === 'status') {
      await this.playMove(side, move);
    } else if (!(await this.turns.missed(side))) {
      await this.wait(200);
    }
    const target = this.other(side);
    if (!(await this.playEffect('blow:miss', side))) {
      await this.go(
        gsap
          .timeline()
          .to(this.image(target), {
            x: target === 'RIVAL' ? 34 : -34,
            duration: 0.12,
            yoyo: true,
            repeat: 1,
            ease: 'power2.out',
          })
          .call(() => this.play('attackMiss'), [], 0),
      );
    }
    this.float(this.wrap(target), this.text('battle.floatMissed'), 'normal', 30);
    await this.say('battle.missed', { name: this.name(user) });
    return told + 1;
  }

  /**
   * The banner of the ability, with its animation. What it does to the other side is told along with
   * it, in one sentence; the rest is told by its own events
   */
  private async useAbility(
    { side, ability }: EventOf<'ability'>,
    rest: BattleEvent[],
  ): Promise<number> {
    const name = this.sideName(side);
    const abilityName = this.abilityName(ability);
    await this.itemBannerGone();
    this.announce(side, name, abilityName);
    const next = rest[0];
    if (!(await this.showAbility(side, ability, rest))) {
      await this.wait(350);
    }
    const foe = this.other(side);
    if (next?.type === 'weather' && next.phase === 'start') {
      if (!this.seen.has(next)) {
        this.startField(this.weather, next);
      }
      await this.say(`battleFieldByAbility.${next.id}`, { ability: abilityName, name });
      return 1;
    }
    if (next?.type === 'statChange' && next.side === foe && next.change < 0) {
      await this.showStat(next);
      await this.say('battle.abilityStatDown', {
        ability: abilityName,
        name,
        stat: this.text(`battleStatThe.${STAT_NAMES[next.stat]}` as TranslationKey),
        target: this.sideName(foe),
      });
      return 1;
    }
    if (next?.type === 'statusApplied' && next.side === foe) {
      if (!this.seen.has(next)) {
        await this.playStatus(foe, STATUS_STYLES[next.status].anim);
      }
      this.showStatus(next);
      await this.say(`battleAbilityStatus.${next.status}`, {
        ability: abilityName,
        name,
        target: this.sideName(foe),
      });
      return 1;
    }
    if (next?.type === 'boost' && next.side === side) {
      this.boost(next);
      await this.say('battle.abilityBoost', {
        ability: abilityName,
        name,
        type: this.text(`types.${next.moveType}`),
      });
      return 1;
    }
    return 0;
  }

  /**
   * The banner of the item, with what it does and what is said of it at once; then it bursts, if it
   * does so, and is seen no more if it is spent. The HP it gives, the stat it raises and who it
   * sticks to are told along with it
   */
  private async useItem(
    { side, item, spent }: EventOf<'item'>,
    [next]: BattleEvent[],
  ): Promise<number> {
    await this.hold(loadHeldItems().catch(() => []));
    await this.abilityBannersGone();
    await this.itemBannerGone();
    const show = showOf(item, side, spent, next);
    const name = this.itemName(item);
    const holder = this.sideName(side);
    const move = this.used[side];
    // That of the rival is seen from now on
    this.patch(side, { heldItem: item });
    const sticks = sticksTo(side, next);
    if (sticks) {
      this.patch(this.other(side), { heldItem: undefined });
    }
    this.actingItem.set({ side, state: show.part === 'break' ? 'gone' : 'on' });
    this.announceItem({ id: ++this.bannerId, item, name, holder });
    this.render();
    const type = move ? this.catalog()?.moves[move]?.type : undefined;
    const play = (part: ItemPart, sound: MoveSound) =>
      this.hold(
        this.animations.playItem(
          part,
          sound,
          this.stage(side),
          this.abort.signal,
          type,
          show.effect,
        ),
      );
    const seen = async () => {
      if (!show.part || !(await play(show.part, show.sound))) {
        this.animations.soundItem(show.sound);
        if (show.effect) {
          this.animations.soundItem(show.effect);
        }
      }
    };
    if (next && show.shows) {
      this.seen.add(next);
    }
    const stat = next?.type === 'statChange' ? this.statName(next.stat) : '';
    const said = {
      item: name,
      name: holder,
      rival: this.sideName(this.other(side)),
      move: move ? this.moveName(move) : '',
      stat,
    };
    await Promise.all([
      seen(),
      this.say(show.said, said),
      show.said === 'battleItems.heals' && this.refill(next as EventOf<'heal'>),
      RAISES.includes(show.said) && this.showStat(next as EventOf<'statChange'>),
    ]);
    if (spent && show.bursts) {
      this.actingItem.set({ side, state: 'gone' });
      if (!(await play('break', 'itemBreak'))) {
        this.animations.soundItem('itemBreak');
      }
    }
    this.actingItem.set(null);
    if (spent) {
      this.patch(side, { heldItem: undefined, spentItem: item });
    }
    return sticks || show.said === 'battleItems.heals' || RAISES.includes(show.said) ? 1 : 0;
  }

  /**
   * The banner of an item that is taken, changes hands, comes back or is seen, with what is said of
   * it. The boxes tell who holds it from then on
   */
  private async moveItem(event: EventOf<'itemMoved'>): Promise<void> {
    const { side, item, fate, emptied } = event;
    await this.hold(loadHeldItems().catch(() => []));
    await this.abilityBannersGone();
    await this.itemBannerGone();
    const { part, sound, said } = FATES[fate];
    const gained = GAINED.includes(fate);
    const name = this.itemName(item);
    if (emptied && emptied !== side) {
      this.patch(emptied, { heldItem: undefined });
    }
    if (fate !== 'EATEN') {
      // The one it had used up is the one that comes back
      this.patch(side, { heldItem: item, ...(gained && { spentItem: undefined }) });
      this.actingItem.set({ side, state: emptied === side ? 'gone' : 'on' });
    }
    this.announceItem({ id: ++this.bannerId, item, name, holder: this.sideName(side) });
    this.render();
    const seen = async () => {
      if (this.seen.has(event)) {
        return;
      }
      if (
        !part ||
        !(await this.hold(
          this.animations.playItem(part, sound, this.stage(side), this.abort.signal),
        ))
      ) {
        this.animations.soundItem(sound);
      }
    };
    await Promise.all([
      seen(),
      this.say(said, {
        item: name,
        name: this.sideName(side),
        rival: this.sideName(this.other(side)),
      }),
    ]);
    this.actingItem.set(null);
    if (emptied === side) {
      const spent = fate === 'THROWN' || fate === 'OFFERED';
      this.patch(side, { heldItem: undefined, ...(spent && { spentItem: item }) });
    }
  }

  private itemName(item: string): string {
    return heldItem(item)?.name[this.language.language()] ?? item.replaceAll('-', ' ');
  }

  /** The bar fills up along with the animation of the item that does it */
  private async refill({ side, amount, hp }: EventOf<'heal'>): Promise<void> {
    this.heal.set({ side, amount });
    this.render();
    await this.drain(side, hp);
    await this.wait(700);
    this.heal.set(null);
  }

  private announceItem(banner: ItemBanner): void {
    this.itemBanner.set(banner);
    this.later(BANNER_MS, () => {
      if (this.itemBanner() === banner) {
        this.itemBanner.set(null);
      }
    });
  }

  /** An item and an ability are never announced at once: each one waits for the other to go away */
  private async abilityBannersGone(): Promise<void> {
    if (this.calm()) {
      this.banners.set([]);
    }
    while (this.banners().length) {
      await this.wait(50);
    }
  }

  private async itemBannerGone(): Promise<void> {
    if (this.calm()) {
      this.itemBanner.set(null);
    }
    while (this.itemBanner()) {
      await this.wait(50);
    }
  }

  /** The animation of an ability. Tells whether it is seen, and with it some of what comes next */
  private async showAbility(side: SideId, ability: string, rest: BattleEvent[]): Promise<boolean> {
    const next = rest[0];
    // It recovers HP in it, so it is not for the sun that hurts it
    if (ability === 'dry-skin' && next?.type === 'damage') {
      return false;
    }
    const shown = shownBy(ability, rest);
    // The weather comes with the animation, and stays when it is over
    const over = () => {
      if (next?.type === 'weather' && shown.includes(next)) {
        this.weather.set({ id: next.id, turns: next.turns });
        this.render();
      }
    };
    const { signal } = this.abort;
    const played = await this.hold(
      this.animations.playAbility(ability, this.stage(side), signal, { over }),
    );
    if (played) {
      shown.forEach((event) => this.seen.add(event));
      over();
    }
    return played;
  }

  private announce(side: SideId, name: string, ability: string): void {
    const id = ++this.bannerId;
    this.banners.update((banners) => [
      ...banners.filter((banner) => banner.side !== side),
      { id, side, name, ability, icon: spriteOf(this.active(side), { plain: true }) },
    ]);
    this.later(BANNER_MS, () =>
      this.banners.update((banners) => banners.filter((banner) => banner.id !== id)),
    );
  }

  /** Something that goes on by itself, at the speed of the battle */
  private later(ms: number, done: () => void): void {
    const cancel = this.clock.after(ms / this.store.speed(), () => {
      this.timers.delete(cancel);
      done();
    });
    this.timers.add(cancel);
  }

  /** A weather or a terrain starts, loses a turn or fades away */
  private async field<T extends WeatherId | TerrainId>(
    shown: WritableSignal<FieldView<T> | null>,
    event: { phase: 'start' | 'turn' | 'end'; id: T; turns?: number },
  ): Promise<void> {
    if (event.phase === 'turn') {
      shown.set({ id: event.id, turns: event.turns });
    } else if (event.phase === 'start') {
      this.startField(shown, event);
      await this.say(`battleFieldStart.${event.id}`);
    } else {
      this.endField(shown);
      await this.say(`battleFieldEnd.${event.id}`);
    }
  }

  private startField<T extends string>(
    shown: WritableSignal<FieldView<T> | null>,
    { id, turns }: FieldState<T>,
  ): void {
    shown.set({ id, turns, starting: true });
  }

  private endField<T extends string>(shown: WritableSignal<FieldView<T> | null>): void {
    const current = shown();
    if (!current) {
      return;
    }
    const ending = { ...current, ending: true };
    shown.set(ending);
    this.later(this.calm() ? 120 : FADE_MS, () => {
      // Unless another one has taken its place meanwhile
      if (shown() === ending) {
        shown.set(null);
      }
    });
  }

  /** A room opens or fades away. Nothing is said of a Fairy Lock that is over, as in the games */
  private async room({ id, phase }: EventOf<'room'>): Promise<void> {
    if (phase === 'start') {
      this.rooms.update((rooms) => [
        ...rooms.filter((room) => room.id !== id),
        { id, starting: true },
      ]);
      await this.say(`battleRoomStart.${id}`);
      return;
    }
    const ending: FieldView<RoomId> = { id, ending: true };
    this.rooms.update((rooms) => rooms.map((room) => (room.id === id ? ending : room)));
    this.later(this.calm() ? 120 : FADE_MS, () =>
      this.rooms.update((rooms) => rooms.filter((room) => room !== ending)),
    );
    if (id !== 'fairy-lock') {
      await this.say(`battleRoomEnd.${id}`);
    }
  }

  /** What the events did not tell is taken from the server, without cutting a fade short */
  private syncField({ weather, terrain, rooms = {} }: Battle): void {
    this.rooms.update((shown) => [
      ...(Object.entries(rooms) as [RoomId, number][]).map(([id, turns]) => ({ id, turns })),
      ...shown.filter(({ id, ending }) => ending && !(id in rooms)),
    ]);
    if (weather || !this.weather()?.ending) {
      this.weather.set(weather ?? null);
    }
    if (terrain || !this.terrain()?.ending) {
      this.terrain.set(terrain ?? null);
    }
  }

  /** A barrier goes up, stops something or goes away; the turns it has left come with the turn */
  private async barrier(event: EventOf<'barrier'>, rest: BattleEvent[]): Promise<number> {
    const { side, id, phase } = event;
    if (phase === 'broken') {
      await this.playEffect('barrier:broken', this.other(side));
      // The others fall with it
      const last = rest.findIndex((next) => next.type !== 'barrier' || next.phase !== 'broken');
      const fallen = [event, ...(last < 0 ? rest : rest.slice(0, last))] as EventOf<'barrier'>[];
      this.setSide(side, { barriers: without(this.sideOf(side).barriers, fallen) });
      await this.say(`battleBarrierBroken.${side}`);
      return fallen.length - 1;
    }
    const effect = phase === 'hold' ? HOLDS[id] : phase === 'end' ? 'barrier:ends' : undefined;
    if (effect) {
      await this.playEffect(effect, side);
    }
    const { barriers } = this.sideOf(side);
    if (phase === 'start') {
      this.setSide(side, { barriers: { ...barriers, [id]: 0 } });
    } else if (phase === 'end') {
      this.setSide(side, { barriers: without(barriers, [event]) });
    }
    const name = this.sideName(side);
    if (phase === 'hold') {
      await this.say(`battleBarrierHold.${id}` as TranslationKey, { name });
    } else {
      await this.say(
        phase === 'start' ? `battleBarrierStart.${side}-${id}` : `battleBarrierEnd.${side}-${id}`,
      );
    }
    return 0;
  }

  /** A hazard gets a layer more, or is taken away along with the others */
  private async hazard(event: EventOf<'hazard'>, rest: BattleEvent[]): Promise<number> {
    const { side, phase, id, layers } = event;
    const name = this.sideName(side);
    if (phase === 'start') {
      this.setSide(side, { hazards: { ...this.sideOf(side).hazards, [id]: layers } });
      await this.say(`battleHazardStart.${side}-${id}`);
      return 0;
    }
    if (phase === 'stepped') {
      await this.playEffect('hazard:sticky-web', side);
      await this.say('battleHazards.stepped', { name });
      return 0;
    }
    const others = rest.findIndex(
      (next) =>
        next.type !== 'hazard' || next.phase !== phase || (phase === 'blown' && next.side !== side),
    );
    const swept = phase === 'absorbed' ? [] : rest.slice(0, others < 0 ? rest.length : others);
    await this.playEffect(phase === 'absorbed' ? 'hazard:absorbed' : 'hazard:swept', side);
    const gone = [event, ...swept] as EventOf<'hazard'>[];
    this.setSide(side, { hazards: without(this.sideOf(side).hazards, gone) });
    await this.say(phase === 'blown' ? `battleHazardsBlown.${side}` : `battleHazards.${phase}`, {
      name,
    });
    return swept.length;
  }

  private sideOf(side: SideId): { hazards?: Hazards; barriers?: Barriers } {
    const battle = this.shown()!;
    return side === 'PLAYER' ? battle.player : battle.rival;
  }

  private setSide(side: SideId, now: { hazards?: Hazards; barriers?: Barriers }): void {
    const battle = this.shown()!;
    const team = side === 'PLAYER' ? 'player' : 'rival';
    this.shown.set({ ...battle, [team]: { ...battle[team], ...now } });
  }

  /** What is on each side goes to the other one */
  private changeCourts(): void {
    const [own, rival] = SIDES.map((side) => this.sideOf(side));
    this.setSide('PLAYER', { hazards: rival.hazards, barriers: rival.barriers });
    this.setSide('RIVAL', { hazards: own.hazards, barriers: own.barriers });
  }

  /** Its move gets stronger, which is seen with the ability that does it */
  private boost(event: EventOf<'boost'>): void {
    if (!this.seen.has(event)) {
      this.play('statup');
    }
  }

  private abilityName(id: string): string {
    const ability = this.catalog()?.abilities[id];
    const name = UNCATALOGED.includes(id)
      ? this.text(`battleAbilityNames.${id}` as TranslationKey)
      : (ability?.[this.language.language()] ?? id.replaceAll('-', ' '));
    return name.toLocaleUpperCase();
  }

  /** How the blow whose damage was just told is, by what is told after it */
  private blowOf(rest: BattleEvent[]): { id: BlowId; critical: boolean; effective: boolean } {
    const next = rest.findIndex(({ type }) => type === 'move');
    const told = rest
      .slice(0, next < 0 ? rest.length : next)
      .find((event) => event.type === 'effectiveness');
    const multiplier = told?.type === 'effectiveness' ? told.multiplier : 1;
    const critical = rest[0]?.type === 'critical';
    const id = critical
      ? 'blow:critical'
      : multiplier > 1
        ? 'blow:super-effective'
        : multiplier < 1
          ? 'blow:not-very-effective'
          : 'blow:normal';
    return { id, critical, effective: multiplier > 1 };
  }

  /** How the first blow of a move on a side will be, if it hits it */
  private blowOn(side: SideId, rest: BattleEvent[]): BlowId | undefined {
    const at = rest.findIndex(
      (event) =>
        event.type === 'move' ||
        (event.type === 'damage' && event.source === 'MOVE' && event.side === side),
    );
    return rest[at]?.type === 'damage' ? this.blowOf(rest.slice(at + 1)).id : undefined;
  }

  /** `seen` when what hurts it has just been shown */
  private async damage(event: EventOf<'damage'>, rest: BattleEvent[], seen = false): Promise<void> {
    const { side, amount, hp, source } = event;
    if (SHOWN_BEFORE.includes(source)) {
      await this.drain(side, hp);
      return;
    }
    if (source === 'TRAP') {
      await this.playTrap(side, 'n');
    }
    const part = source === 'SALT_CURE' ? 'salt-cure:n' : 'nightmare:n';
    const left = ['SALT_CURE', 'NIGHTMARE'].includes(source) && (await this.playLeft(part, side));
    const blow = source === 'MOVE' ? this.blowOf(rest) : null;
    const { critical, effective } = blow ?? { critical: false, effective: false };
    let own = seen || left || this.seen.has(event);
    if (blow) {
      own = this.struck || (await this.playEffect(blow.id, this.other(side)));
      this.struck = false;
      this.ownBlow = own;
    } else if (!own && HURTS[source]) {
      own = await this.playEffect(HURTS[source], side);
    }
    if (!own) {
      await this.hold(
        this.animations.hit(this.el('scene'), this.image(side), critical || effective ? 2 : 1),
      );
    }
    this.float(this.wrap(side), `−${amount}`, effective ? 'gold' : 'normal', 40);
    if (critical && !own) {
      this.feedback.shake(this.el('scene'), 6, 5);
      this.feedback.flash(this.el('overlay'), '#ffffff', 0.7, 0.3);
    }
    await this.drain(side, hp);
    if (source in HURT_TEXTS) {
      await this.say(HURT_TEXTS[source as keyof typeof HURT_TEXTS], {
        name: this.sideName(side),
        rival: this.sideName(this.other(side)),
      });
    }
  }

  /** The bar fills up to the new HP, with what was given back over its box */
  private async healed(event: EventOf<'heal'>): Promise<void> {
    const { side, amount, hp, source } = event;
    this.heal.set({ side, amount });
    this.render();
    if (source === 'LEECH_SEED') {
      // Seen and told with what it takes from the other one
      await this.drain(side, hp);
      this.heal.set(null);
      return;
    }
    // Along with the bar, which has no effect of its own
    const { effect, said } = source
      ? RECOVERIES[source]
      : ({ effect: 'hp:heal', said: 'battle.healed' } as const);
    const seen =
      this.seen.has(event) ||
      this.animations.playEffect(effect, this.stage(side), this.abort.signal);
    await this.go(
      gsap
        .timeline()
        .from(this.el('heal'), { y: 8, opacity: 0, duration: this.calm() ? 0.01 : 0.25 }),
    );
    await this.drain(side, hp);
    await this.hold(Promise.resolve(seen));
    await this.say(said, { name: this.sideName(side) });
    this.heal.set(null);
  }

  private async statusApplied(event: EventOf<'statusApplied'>): Promise<void> {
    const { side, status, hazard, yawned } = event;
    const own = hazard ? 'hazard:toxic-spikes' : yawned ? 'lasting:yawn' : null;
    if (!own || !(await this.playEffect(own, side))) {
      await this.playStatus(side, STATUS_STYLES[status].anim);
    }
    this.showStatus(event);
    await this.say(`battleStatusOn.${status}`, { name: this.sideName(side) });
  }

  /** The tag of the status appears in the box */
  private showStatus({ side, status }: EventOf<'statusApplied'>): void {
    this.patch(side, status === 'CONFUSION' ? { confused: true } : { status });
    this.render();
    const tag = this.el(this.boxOf(side)).querySelector('[data-bt="status"]');
    if (tag && status !== 'CONFUSION') {
      this.feedback.pop(tag, 1.6);
    }
  }

  private async statusActive(
    { side, status }: EventOf<'statusActive'>,
    rest: BattleEvent[],
  ): Promise<number> {
    const name = this.sideName(side);
    const own = await this.playStatus(side, STATUS_STYLES[status].anim, 'turn');
    if (status === 'CONFUSION') {
      await this.say('battle.isConfused', { name });
      return 0;
    }
    const next = rest[0];
    if (next?.type !== 'damage' || (next.source !== 'BURN' && next.source !== 'POISON')) {
      return 0;
    }
    if (!own) {
      await this.go(
        gsap.timeline().to(this.image(side), { opacity: 0, duration: 0.07, yoyo: true, repeat: 3 }),
      );
    }
    this.float(this.wrap(side), `−${next.amount}`, 'normal', 40);
    await this.drain(side, next.hp);
    await this.say(next.source === 'BURN' ? 'battle.burnHurts' : 'battle.poisonHurts', { name });
    return 1;
  }

  private async tellMessage(event: EventOf<'message'>, rest: BattleEvent[]): Promise<number> {
    const { side, key, move, ability, amount, pokemonType } = event;
    if (key === 'PERISH_COUNT') {
      return this.perishCount(event, rest);
    }
    const name = this.sideName(side);
    const next = rest[0];
    let told = 0;
    if (key === 'HURT_ITSELF') {
      const own = await this.playStatus(side, 'selfhit', 'turn');
      if (next?.type === 'damage' && next.source === 'CONFUSION') {
        await this.damage(next, [], own);
        told = 1;
      }
    }
    if (key === 'NO_EFFECT') {
      await this.playEffect('blow:no-effect', this.other(side));
    }
    // Smack Down already shows it coming down, and Gravity does not
    const falls = key === 'GROUNDED' && this.used[this.other(side)] !== 'smack-down';
    const effect = falls ? 'lasting:grounded' : MESSAGE_EFFECTS[key];
    if (effect && !this.seen.has(event)) {
      await this.playEffect(effect, side);
    }
    if (key === 'TRAPPED') {
      this.traps[side] = this.used[this.other(side)];
    }
    if (key === 'TRAP_ENDED' || key === 'FREED_BY_SPIN') {
      await this.playTrap(side, 'free');
      delete this.traps[side];
    }
    if (key === 'STATS_CLEARED' || key === 'ALL_STATS_CLEARED') {
      this.patch('PLAYER', { stages: {} });
      this.patch('RIVAL', { stages: {} });
    }
    if (key === 'COURTS_CHANGED') {
      this.changeCourts();
    }
    const left = LEAVES[key];
    if (left) {
      this.leaves(side, amount ? { ...left, turns: amount } : left);
    }
    if (key === 'ATTACK_AND_DEFENSE_SWAPPED') {
      // Used again, they are back in their place
      if (this.active(side).lasting?.some(({ id }) => id === 'POWER_TRICK')) {
        this.drop(side, ['POWER_TRICK']);
      } else {
        this.leaves(side, { id: 'POWER_TRICK' });
      }
    }
    if (ENDS[key]) {
      this.drop(side, [ENDS[key]]);
    }
    if (key === 'GRUDGED') {
      this.patch(side, {
        moves: this.active(side).moves.map((slot) =>
          slot.id === move ? { ...slot, pp: 0 } : slot,
        ),
      });
    }
    if (key === 'WISH_FULFILLED' && (await this.playLeft('wish:hit', this.other(side)))) {
      if (next?.type === 'heal') {
        this.seen.add(next);
      }
    }
    if (key === 'SYRUP_SLOWS') {
      await this.playLeft('syrup-bomb:n', side);
    }
    if (key === 'OCTOLOCK_SQUEEZES') {
      await this.playLeft('octolock:n', side);
    }
    const types = this.typesAfter(event);
    if (types) {
      this.patch(side, { types });
    }
    if (key === 'PP_RESTORED') {
      this.patch(side, {
        moves: this.active(side).moves.map((slot) =>
          slot.id === move ? { ...slot, pp: slot.pp + (amount ?? 0) } : slot,
        ),
      });
    }
    const turn = this.turns.tell(side, key);
    const said = this.say(`battleMessages.${key}`, {
      name,
      rival: this.sideName(this.other(side)),
      move: move ? this.moveName(move) : '',
      ability: ability ? this.abilityName(ability) : '',
      amount: amount ?? 0,
      type: pokemonType ? this.text(`types.${pokemonType}`) : '',
    });
    await Promise.all([said, turn]);
    return told;
  }

  /** The chip of what a move has just left on someone */
  private leaves(side: SideId, left: Lasting): void {
    const { lasting = [] } = this.active(side);
    if (!lasting.some(({ id }) => id === left.id)) {
      this.patch(side, { lasting: [...lasting, left] });
    }
  }

  private drop(side: SideId, gone: LastingId[]): void {
    const { lasting } = this.active(side);
    if (lasting?.some(({ id }) => gone.includes(id))) {
      this.patch(side, { lasting: lasting.filter(({ id }) => !gone.includes(id)) });
    }
  }

  /** The types a move has just given to someone, if it has */
  private typesAfter({ side, key, pokemonType }: EventOf<'message'>): PokemonType[] | null {
    switch (key) {
      case 'SOAKED':
        return ['water'];
      case 'TYPE_CHANGED':
        return pokemonType ? [pokemonType] : null;
      case 'TYPE_ADDED':
        return pokemonType ? [...this.active(side).types, pokemonType] : null;
      case 'BURNT_OUT':
        return this.active(side).types.filter((type) => type !== 'fire');
      case 'ELECTRICITY_SPENT':
        return this.active(side).types.filter((type) => type !== 'electric');
      case 'TYPE_COPIED':
        return this.active(this.other(side)).types;
      default:
        return null;
    }
  }

  /** What is left of a Perish Song, seen once when it is the same for both */
  private async perishCount(event: EventOf<'message'>, [next]: BattleEvent[]): Promise<number> {
    const { side, amount = 0 } = event;
    const both =
      next?.type === 'message' && next.key === 'PERISH_COUNT' && next.amount === amount
        ? [side, next.side]
        : [side];
    const part = `perish-song:${both.length > 1 ? '' : 'alone-'}${amount}`;
    await this.hold(this.animations.playOwn(part, this.stage(side), this.abort.signal));
    for (const one of both) {
      await this.say('battleMessages.PERISH_COUNT', { name: this.sideName(one), amount });
    }
    return both.length - 1;
  }

  private async statChange(event: EventOf<'statChange'>): Promise<void> {
    const { side, stat, change, stage } = event;
    const name = this.sideName(side);
    const statName = this.statName(stat);
    const down = change < 0 || (change === 0 && stage < 0);
    await this.showStat(event);
    const key = change === 0 ? (down ? 'statLowest' : 'statHighest') : down ? 'statDown' : 'statUp';
    await this.say(`battle.${key}`, { name, stat: statName });
  }

  private statName(stat: BattleStat): string {
    return this.text(`battleStatNames.${STAT_NAMES[stat]}` as TranslationKey);
  }

  /** The doll that takes the hits for a Pokémon comes out, takes one or breaks */
  private async substitute({ side, phase }: EventOf<'substitute'>): Promise<void> {
    if (phase === 'start') {
      this.patch(side, { substitute: true });
      await this.hold(this.putDoll(side));
      await this.say('battle.substituteUp', { name: this.sideName(side) });
      return;
    }
    const broken = phase === 'broken';
    this.patch(side, { substitute: !broken });
    // It takes the place of the one that stands there, and that one comes back after a hit
    const standing = broken ? null : this.animations.stand('substitute:stands', this.stage(side));
    const back = await this.hold(Promise.resolve(standing));
    const effect = broken ? 'substitute:broken' : 'substitute:hit';
    const seen = await this.hold(
      this.animations.playEffect(effect, this.stage(side), this.abort.signal, {
        shown: () => this.takeDoll(side),
        over: () => {
          if (back) {
            this.dolls[side] = back();
          }
        },
      }),
    );
    if (broken) {
      this.takeDoll(side);
    } else if (!this.dolls[side] && back) {
      this.dolls[side] = back();
    }
    if (!seen) {
      this.play('hit');
    }
    const key = broken ? 'battle.substituteBroken' : 'battle.substituteHit';
    await this.say(key, { name: this.sideName(side) });
  }

  private async putDoll(side: SideId): Promise<void> {
    const start = await this.animations.stand('substitute:stands', this.stage(side));
    if (start && !this.abort.signal.aborted) {
      this.takeDoll(side);
      this.dolls[side] = start();
    }
  }

  private takeDoll(side: SideId): void {
    this.dolls[side]?.stop();
    delete this.dolls[side];
  }

  /** After a reload, the doll in front of a Pokémon and whoever is out of sight */
  private async asItWas(side: SideId): Promise<void> {
    const { substitute, hiding } = this.active(side);
    if (substitute) {
      await this.putDoll(side);
    }
    if (hiding) {
      await this.turns.resume(side, hiding);
    }
  }

  /** A fainted one of the team has HP again, and stays where it was */
  private async revived({ side, index, hp }: EventOf<'revived'>): Promise<void> {
    this.shown.set(this.withMember(this.shown()!, side, index, { hp, status: null }));
    const battle = this.shown()!;
    const member = (side === 'PLAYER' ? battle.player : battle.rival).members[index];
    this.play('statup');
    await this.say('battle.revived', { name: this.trueName(member) });
  }

  /** The arrows over the Pokémon, and then the chip in its box */
  private async showStat(event: EventOf<'statChange'>): Promise<void> {
    const { side, stat, change, stage } = event;
    const effect: EffectId = !change
      ? 'stat:limit'
      : change > 0
        ? change > 1
          ? 'stat:up-high'
          : 'stat:up'
        : change < -1
          ? 'stat:down-low'
          : 'stat:down';
    if (!this.seen.has(event) && !(await this.playEffect(effect, side)) && change !== 0) {
      this.play(change < 0 ? 'statdown' : 'statup');
    }
    const stages = { ...this.active(side).stages };
    if (stage) {
      stages[stat] = stage;
    } else {
      delete stages[stat];
    }
    this.patch(side, { stages });
  }

  /** Takes the look of the one in front; the box stays as it was */
  private async transform({ side, pokemonId, shiny, sprite }: EventOf<'transform'>): Promise<void> {
    const name = this.sideName(side);
    const { types } = this.active(this.other(side));
    await this.changeLook(side, { transformedInto: { pokemonId, shiny, sprite }, types });
    // The player is told when the menu comes back
    if (side === 'RIVAL') {
      const rival = this.species(pokemonId).toLocaleUpperCase();
      await this.say('battle.transformed', { name, rival });
    }
  }

  /** The sprite of the Pokémon of a side, as it is or with these `changes` */
  private lookOf(side: SideId, changes: Partial<BattleMember> = {}): string {
    return spriteOf({ ...this.active(side), ...changes }, { back: side === 'PLAYER' });
  }

  private fetch(urls: string[]): Promise<void> {
    return this.images.preload(urls, { concurrency: urls.length });
  }

  /** Waits for the sprites of what is about to be seen, but not forever */
  private bring(urls: string[]): Promise<void> {
    return this.hold(this.images.arrival(urls, this.clock));
  }

  /** The new look of a Pokémon, with these `changes`, comes out of a flash once its sprite is there to be seen */
  private async changeLook(
    side: SideId,
    changes: Partial<BattleMember>,
    show = () => this.patch(side, changes),
  ): Promise<void> {
    await this.bring([this.lookOf(side, changes)]);
    show();
    this.render();
    await this.go(
      gsap
        .timeline()
        .fromTo(
          this.image(side),
          { filter: 'brightness(8)' },
          { filter: 'brightness(1)', duration: this.calm() ? 0.01 : 0.4 },
        ),
    );
  }

  /** It takes another form, or its own one back, as the weather or its HP ask for */
  private async changeForm({ side, sprite, types, ability }: EventOf<'form'>): Promise<void> {
    if (ability) {
      await this.showAbility(side, ability, []);
    }
    await this.changeLook(side, { sprite, types });
    await this.say('battle.formChanged', { name: this.sideName(side) });
  }

  /**
   * Its Illusion is over. That of the rival was where the one it looked like is, so the two change their
   * places in the team, each one as it is
   */
  private async unmask(event: EventOf<'unmasked'>): Promise<void> {
    const { side, index, pokemonId, shiny, nickname, gender, types, hp, maxHp } = event;
    await this.showAbility(side, 'illusion', []);
    const bare = {
      pokemonId,
      shiny,
      nickname,
      gender,
      types,
      hp,
      maxHp,
      sprite: undefined,
      disguise: undefined,
    };
    await this.changeLook(side, bare, () => {
      const battle = this.shown()!;
      const team = side === 'PLAYER' ? 'player' : 'rival';
      const { active, members } = battle[team];
      const seen = members[active];
      const look = {
        pokemonId: seen.pokemonId,
        shiny: seen.shiny,
        nickname: seen.nickname,
        gender: seen.gender,
      };
      this.shown.set({
        ...battle,
        [team]: {
          ...battle[team],
          active: index,
          members: members.map((member, place) =>
            place === index
              ? { ...seen, ...bare }
              : place === active
                ? { ...members[index], ...look }
                : member,
          ),
        },
      });
    });
    await this.say('battle.unmasked', { name: this.sideName(side) });
  }

  /** How it flew has been seen in the throw: what is left is the wild one gone, or out again */
  private async ballThrown({ ball, caught, returned }: EventOf<'ball'>): Promise<void> {
    const name = this.sideName('RIVAL');
    if (caught) {
      this.takeDoll('RIVAL');
      this.hide(['foe', 'foebox']);
      await this.say('capture.caught', { name });
      return;
    }
    const label = BALLS.find((known) => known.name === ball)?.label[this.language.language()];
    this.brokeOut.set({ ball: label ?? ball, missed: this.missed, returned: !!returned });
    this.hint.set(this.text('battle.turnSpent', { name }));
    this.render();
    const said = this.say(this.missed ? 'capture.missed' : 'capture.brokeFree');
    said.catch(ignoreStop);
    if (!this.missed) {
      await this.go(
        gsap.timeline().fromTo(this.image('RIVAL'), { opacity: 0 }, { opacity: 1, duration: 0.25 }),
      );
    }
    await said;
    await this.wait(900);
    this.hint.set('');
    this.brokeOut.set(null);
  }

  private async fainted(
    { side, cause }: EventOf<'fainted'>,
    rest: BattleEvent[],
    battle: Battle,
  ): Promise<void> {
    const name = this.sideName(side);
    this.takeDoll(side);
    this.patch(side, { hp: 0, stages: {}, lasting: [], substitute: false });
    this.drop(this.other(side), TIED);
    gsap.set(this.wrap(side), { overflow: 'hidden' });
    this.play('faint');
    await this.go(
      gsap.timeline().to(this.image(side), {
        yPercent: 110,
        duration: this.calm() ? 0.01 : 0.45,
        ease: 'power2.in',
      }),
    );
    if (cause) {
      // Its box stays, at 0 HP
      await this.say('battle.selfFainted', { name, move: this.moveName(cause) });
    } else {
      await this.slideBox(this.boxOf(side), side === 'RIVAL' ? -60 : 60, true);
      await this.say('battle.fainted', { name });
    }
    const lastOfThem =
      side === 'RIVAL' &&
      battle.outcome === 'WON' &&
      !rest.some((next) => next.type === 'fainted' && next.side === 'RIVAL');
    if (lastOfThem && (battle.trainer || battle.friend)) {
      this.play('jRaro');
      await this.say(this.versus('beaten'), { trainer: this.trainerName() });
    }
  }

  private async switch({
    side,
    to,
    stages = {},
    confused = false,
    substitute = false,
    hp,
    maxHp,
    status,
    sprite,
    disguise,
  }: EventOf<'switch'>): Promise<void> {
    const old = this.active(side);
    const trainer = this.trainerName();
    this.takeDoll(side);
    const next = (side === 'PLAYER' ? this.shown()!.player : this.shown()!.rival).members[to];
    void this.fetch([this.lookOf(side, { ...next, transformedInto: undefined, sprite, disguise })]);
    if (old.hp > 0) {
      await (side === 'PLAYER'
        ? this.say('battle.comeBack', { name: this.name(old) })
        : this.say(this.versus('withdraws'), { trainer, name: this.name(old) }));
      await this.recall(side);
      await this.slideBox(this.boxOf(side), side === 'RIVAL' ? -60 : 60, true);
    }
    // Whoever leaves the battle is itself again
    this.patch(side, {
      transformedInto: undefined,
      disguise: undefined,
      stages: {},
      lasting: [],
      substitute: false,
    });
    this.drop(this.other(side), TIED);
    const battle = this.shown()!;
    const team = side === 'PLAYER' ? 'player' : 'rival';
    this.shown.set({ ...battle, [team]: { ...battle[team], active: to } });
    // Baton Pass leaves some on the next one, and Shed Tail its Substitute
    this.patch(side, { stages, confused, substitute, sprite, disguise });
    if (hp !== undefined && maxHp !== undefined) {
      // It may not be who was thought to be there
      this.patch(side, { hp, maxHp, status: status ?? null });
    }
    const member = this.active(side);
    if (side === 'PLAYER') {
      this.exp.set(expPercent(member.experience, member.experienceToNext));
    }
    this.render();
    this.resetSide(side);
    this.hide(side === 'PLAYER' ? ['me', 'mebox'] : ['foe', 'foebox']);
    const name = this.name(member);
    await this.sendOut(
      side,
      side === 'PLAYER'
        ? this.say('battle.go', { name })
        : this.say(this.versus('sentOut'), { trainer, name }),
    );
    if (substitute) {
      await this.hold(this.putDoll(side));
    }
  }

  private trainerGone(): void {
    this.trainer.set(null);
    this.alone.set(false);
    this.waiting.set(false);
  }

  /** The trainer says who they are and waits for the player */
  private async introduce({ phrase }: TrainerPresentation): Promise<void> {
    this.waiting.set(true);
    this.render();
    this.root.querySelector<HTMLElement>('[data-continue]')?.focus({ preventScroll: true });
    this.type(phrase).catch(ignoreStop);
    await this.hold(new Promise<void>((resolve) => (this.goOn = resolve)));
    this.waiting.set(false);
    this.alone.set(false);
    this.render();
  }

  /**
   * The trainer slides away to the right and throws the ball, their Pokémon comes out of it and
   * then the one of the player, with both boxes
   */
  private async leaveAndSendOut(trainer: string): Promise<void> {
    const rival = this.image('RIVAL');
    const own = this.image('PLAYER');
    const boxes = [this.el('foebox'), this.el('mebox')];
    const calm = this.calm();
    const far = this.phone() ? FAR.phone : FAR.wide;
    const sentOut = this.say(this.versus('sentOut'), { trainer, name: this.sideName('RIVAL') });
    sentOut.catch(ignoreStop);
    if (calm) {
      gsap.set(rival, { scale: 1 });
      this.play('cry');
    } else {
      await this.go(this.trainerLeaves(far));
      await this.go(this.rivalPops(rival));
    }
    this.trainerGone();
    this.render();
    await sentOut;
    const go = this.say('battle.go', { name: this.sideName('PLAYER') });
    go.catch(ignoreStop);
    this.play('cry');
    if (calm) {
      gsap.set(own, { scale: 1 });
      gsap.set(boxes, { opacity: 1 });
    } else {
      await this.go(
        gsap
          .timeline()
          .set(own, { scale: 1, x: far.own, opacity: 0 })
          .to(own, { x: 0, duration: 0.45, ease: EASE_OUT }, 0)
          .to(own, { opacity: 1, duration: 0.25, ease: 'none' }, 0)
          .to(boxes, { opacity: 1, duration: 0.3, ease: 'none' }, 0)
          .to(
            rival,
            { filter: 'brightness(1) saturate(1)', duration: 0.5, ease: 'power1.inOut' },
            0.25,
          )
          .set(rival, { clearProps: 'filter' })
          .set({}, {}, OWN_OUT_S),
      );
    }
    await go;
  }

  private trainerLeaves(far: (typeof FAR)['wide']): gsap.core.Timeline {
    const trainer = this.el('trainer');
    const ball = this.el('trainerball');
    const [handX, handY] = far.hand;
    const [topX, topY] = far.top;
    return gsap
      .timeline()
      .call(() => this.play('throw'))
      .to(this.el('trainercard'), { opacity: 0, duration: 0.25, ease: 'none' }, 0)
      .to(trainer, { x: far.trainer, duration: 0.7, ease: LEAVE_EASE }, 0)
      .to(trainer, { opacity: 0, duration: 0.17, ease: 'none' }, 0.55)
      .set(ball, { visibility: 'visible', x: handX, y: handY, rotation: 0 }, 0)
      .to(ball, { x: topX, y: topY, rotation: 200, duration: 0.28, ease: ARC_EASE }, 0)
      .to(ball, { x: 0, y: 0, rotation: 0, duration: 0.42, ease: ARC_EASE }, 0.28)
      .set(ball, { visibility: 'hidden' }, LEAVE_S);
  }

  private rivalPops(rival: HTMLElement): gsap.core.Timeline {
    const bright = { filter: 'brightness(3) saturate(0.2)', duration: 0.5, ease: 'power1.inOut' };
    return gsap
      .timeline()
      .call(() => this.play('ballOpen'))
      .fromTo(
        this.el('trainerburst'),
        { scale: 0.2, opacity: 1 },
        { scale: 1.7, opacity: 0, duration: 0.6, ease: EASE_OUT },
        0,
      )
      .fromTo(
        rival,
        { scale: 0.05, filter: 'brightness(1) saturate(1)' },
        { scale: 1, duration: 0.45, ease: POP_EASE },
        0,
      )
      .to(rival, bright, 0.25)
      .call(() => this.play('cry'), [], 0.25)
      .set({}, {}, RIVAL_OUT_S);
  }

  /** The ball flies, opens, the Pokémon appears and its box slides in */
  private async sendOut(side: SideId, said: Promise<void>): Promise<void> {
    said.catch(ignoreStop);
    await this.bring([this.lookOf(side)]);
    await this.throwBall(side);
    await this.appear(this.image(side));
    if (side === 'RIVAL') {
      void this.slideBox('foebox', -340).catch(ignoreStop);
    } else {
      await this.slideBox('mebox', 340);
    }
    await said;
  }

  /**
   * What the team gets of a beaten rival, and the levels it goes up. With only the one out, it is its
   * bar and no more. With others, its bar goes up first, then the panel with the whole team, and then
   * the levels of the rest. Tells how many of the following events it also told
   */
  private async gainExperience(
    first: EventOf<'experience'>,
    rest: BattleEvent[],
    after: Battle,
  ): Promise<number> {
    const gains = experienceOf(first, rest);
    const active = this.shown()!.player.active;
    if (gains.every(({ index }) => index === active)) {
      await this.experience(first, rest, after);
      return 0;
    }
    const own = gains.filter(({ index }) => index === active);
    for (const event of own) {
      await (event.type === 'experience'
        ? this.experience(event, own, after)
        : this.levelUp(event, after));
    }
    await this.showTeamExperience(gains, after);
    for (const event of gains) {
      if (event.type === 'levelUp' && event.index !== active) {
        await this.levelUp(event, after);
      }
    }
    return gains.length - 1;
  }

  /** The bars of all but the one out go up at once; those that go up a level fill and start again */
  private async showTeamExperience(gains: ExperienceEvent[], after: Battle): Promise<void> {
    const { members, active } = this.shown()!.player;
    const rows = members.map((member, index): TeamExperienceRow => {
      const level = member.realLevel ?? member.level;
      const gained = gains.find((event) => event.type === 'experience' && event.index === index);
      const max = level >= MAX_LEVEL;
      return {
        index,
        name: member.nickname || this.species(member.pokemonId),
        image: (member.shiny ? shinySpriteUrl : spriteUrl)(member.pokemonId),
        level,
        percent: max ? 100 : expPercent(member.experience, member.experienceToNext),
        gain: gained?.type === 'experience' ? gained.amount : null,
        state: member.hp <= 0 ? 'fainted' : max && !gained ? 'max' : 'ready',
      };
    });
    const change = (index: number, changes: Partial<TeamExperienceRow>) => {
      this.teamExperience.update(
        (shown) =>
          shown?.map((row) => (row.index === index ? { ...row, ...changes } : row)) ?? null,
      );
    };
    const timeline = gsap.timeline();
    const time = (seconds: number) => (this.calm() ? 0.01 : seconds);
    const fill = (index: number, from: number, to: number, seconds: number, at: number) => {
      const bar = { v: from };
      timeline.to(
        bar,
        {
          v: to,
          duration: time(seconds),
          ease: 'power1.in',
          onUpdate: () => change(index, { percent: Math.round(bar.v * 10) / 10 }),
        },
        at,
      );
    };
    for (const event of gains) {
      if (event.type !== 'experience' || event.index === active) {
        continue;
      }
      const { index, amount, experience } = event;
      this.gained += amount;
      const member = members[index];
      const levelled = gains.find((next) => next.type === 'levelUp' && next.index === index);
      const from = rows[index].percent;
      if (levelled?.type === 'levelUp') {
        const toNext = after.player.members[index].experienceToNext;
        const level = levelled.level;
        const target = level >= MAX_LEVEL ? 100 : expPercent(experience, toNext);
        fill(index, from, 100, 0.55, 0);
        timeline.call(() => change(index, { level, percent: 0 }), [], time(0.55));
        fill(index, 0, target, 0.55, time(0.55) + 0.001);
      } else {
        const total = member.experience + member.experienceToNext;
        fill(index, from, expPercent(experience, total - experience), 1.1, 0);
        this.patchMember(index, { experience, experienceToNext: total - experience });
      }
    }
    for (let tick = 0; tick < 6 && !this.calm(); tick++) {
      timeline.call(() => this.play('exptick', tick * 3), [], tick * 0.18);
    }
    this.teamExperience.set(rows);
    this.render();
    await this.go(timeline);
    await this.read(TEAM_READ_MS);
    this.teamExperience.set(null);
  }

  private async experience(
    event: EventOf<'experience'>,
    rest: BattleEvent[],
    after: Battle,
  ): Promise<void> {
    const member = this.shown()!.player.members[event.index];
    const levels = rest.some((next) => next.type === 'levelUp' && next.index === event.index);
    // One that fought and has left gains it too, and the bar on the screen is not its own
    const out = event.index === this.shown()!.player.active;
    this.gained += event.amount;
    if (out) {
      this.float(this.el('mebox'), `+${event.amount} EXP`, 'gold', 36);
    }
    const said = this.say('battle.gained', { name: this.trueName(member), amount: event.amount });
    said.catch(ignoreStop);
    const patch = () => {
      if (!levels) {
        this.patchMember(event.index, {
          experience: event.experience,
          experienceToNext: after.player.members[event.index].experienceToNext,
        });
      }
    };
    if (!out) {
      patch();
      await said;
      return;
    }
    const bar = { v: this.exp() };
    const total = member.experience + member.experienceToNext;
    const target = levels ? 100 : expPercent(event.experience, total - event.experience);
    let last = 0;
    await this.go(
      gsap.timeline().to(bar, {
        v: target,
        duration: this.calm() ? 0.01 : 1.1,
        ease: 'power1.in',
        onUpdate: () => {
          this.exp.set(Math.round(bar.v * 10) / 10);
          const step = Math.floor(bar.v / 2.5);
          if (step !== last) {
            last = step;
            this.play('exptick', Math.min(24, step - 34));
          }
        },
      }),
    );
    patch();
    await said;
  }

  private async levelUp(event: EventOf<'levelUp'>, answer: Battle): Promise<void> {
    const { index, level, before, after } = event;
    const member = this.shown()!.player.members[index];
    const final = answer.player.members[index];
    const experience = (final.realLevel ?? final.level) === level ? final.experience : 0;
    // In hard, whoever is above the level of the league fights at it: what goes up is its real one
    const capped = final.realLevel !== undefined && level > final.level;
    const from = member.realLevel ?? member.level;
    const maxHp = !capped
      ? after.hp
      : member.level < final.level
        ? final.maxHp
        : // Already at it, so nothing changes in the battle
          member.maxHp;
    const title = capped
      ? this.text('battle.levelFromTo', { from, level })
      : this.text('battle.floatLevel', { level });
    this.play('levelup');
    this.feedback.vibrate([20, 40, 20]);
    this.patchMember(index, {
      ...(capped ? { level: final.level, realLevel: level } : { level }),
      experience,
      experienceToNext: final.experienceToNext,
      maxHp,
      hp: member.hp > 0 ? member.hp + maxHp - (capped ? member.maxHp : before.hp) : 0,
    });
    // One on the bench is only told: neither the box nor the Pokémon on the screen are its own
    const out = index === this.shown()!.player.active;
    if (out) {
      this.exp.set(0);
    }
    this.render();
    if (out) {
      await this.celebrateLevel(title);
    }
    await this.say(capped ? 'battle.levelUpFrom' : 'battle.levelUp', {
      name: this.trueName(member),
      from,
      level,
    });
    await this.showStats({
      kind: 'level',
      title,
      subtitle: `${this.trueName(member)}: ${
        capped
          ? this.text('battle.statsUpCapped', { level: final.level })
          : this.text('battle.statsUpShort')
      }`,
      rows: statRows(before, after),
    });
    if (out) {
      const bar = { v: 0 };
      const target = expPercent(experience, final.experienceToNext);
      await this.go(
        gsap.timeline().to(bar, { v: target, duration: 0.4, onUpdate: () => this.exp.set(bar.v) }),
      );
      this.exp.set(target);
    }
    await this.wait(1600);
    this.stats.set(null);
  }

  /** The box and the Pokémon of the player out, which has just gone up a level */
  private async celebrateLevel(title: string): Promise<void> {
    const box = this.el('mebox');
    const timeline = gsap
      .timeline()
      .fromTo(
        box,
        { boxShadow: '0 0 0 0 rgba(255,216,74,0)' },
        { boxShadow: '0 0 0 8px rgba(255,216,74,.95)', duration: 0.18, yoyo: true, repeat: 3 },
      )
      .call(
        () => {
          const badge = box.querySelector('[data-bt="level"]');
          if (badge) {
            this.feedback.pop(badge, 1.8);
          }
          this.burst(box, 'stars', ['#ffd84a', '#ffffff', '#f2b942'], 0.7);
        },
        [],
        0,
      );
    if (!this.calm()) {
      timeline.to(
        this.image('PLAYER'),
        { y: -16, duration: 0.15, yoyo: true, repeat: 1, ease: 'power2.out' },
        0,
      );
    }
    await this.go(timeline);
    this.float(box, title, 'gold', 40);
  }

  private async finish(
    answer: TurnResponse,
    rewards: EventOf<'rewards'> | null,
    evolutions: EventOf<'evolution'>[],
  ): Promise<void> {
    const { battle } = answer;
    const outcome = battle.outcome ?? 'FLED';
    if (outcome === 'CAUGHT') {
      await this.showResult(answer, null);
    } else if (outcome === 'WON') {
      await this.showResult(answer, rewards);
    } else {
      if (outcome === 'LOST') {
        this.play('defeat');
        if (battle.league) {
          // Its page tells the rest
          await this.say('battleOver.LOST');
        } else {
          await this.showResult(answer, null);
        }
      }
      this.settle(answer);
    }
    const result = this.result();
    // Those of the Camp are only told when they go up or evolve
    const camp = (answer.camp ?? []).filter((one) => one.level > one.fromLevel);
    for (const evolution of evolutions) {
      await this.bring(this.evolutionImages(evolution));
      this.result.set(null);
      await this.evolve(evolution, battle.player.members[evolution.index]);
    }
    for (const one of camp) {
      this.result.set(null);
      await this.tellCamp(one);
    }
    const evolved = evolutions.length > 0 || camp.some((one) => one.evolvedTo !== undefined);
    if (evolved) {
      // The new stats are read before the battle shows how it ended
      await this.wait(1800);
      this.stats.set(null);
      this.evolution.set(null);
    }
    // What the battle gave stays where the buttons are
    this.result.set(result);
    this.shown.set(battle);
    this.menu.set('over');
    this.busy.set(false);
    if (!evolutions.length && !camp.length) {
      this.message.set(this.text(`battleOver.${outcome}`));
    }
  }

  /** One against a friend may come without what it gave, when it was taken already */
  private settle(answer: TurnResponse): void {
    if (!answer.battle.friend || answer.wallet) {
      this.store.settle(answer);
    }
  }

  private async showResult(
    answer: TurnResponse,
    rewards: EventOf<'rewards'> | null,
  ): Promise<void> {
    const { battle } = answer;
    const won = battle.outcome === 'WON';
    const { caught } = answer;
    if (
      answer.berries?.length ||
      answer.items?.length ||
      caught?.heldItem ||
      answer.gym?.reward.item ||
      answer.league?.reward?.item ||
      answer.tournament?.item?.id
    ) {
      // Their names are in it
      await this.hold(loadHeldItems().catch(() => []));
    }
    const lines = [
      ...(answer.berries ?? []).map((eaten) => ({
        item: eaten.berry,
        ...this.eatenBerry(eaten, battle.player.members[eaten.index]),
      })),
      ...(answer.items ?? []).map((won) => this.wonItem(won, battle.player.members[won.index])),
      ...(caught?.heldItem ? [this.heldByCaught(caught.heldItem, battle)] : []),
    ];
    const trainer = !!battle.trainer;
    const boost = caught ? caught.reputationBoost : answer.reputationBoost;
    const view: ResultView = {
      outcome: caught ? 'CAUGHT' : won ? 'WON' : 'LOST',
      trainer,
      experience: this.gained,
      reputation: caught?.reputationGained ?? rewards?.reputation ?? 0,
      ...(boost ? { boost } : {}),
      money: caught?.earned.pokedollars ?? rewards?.money ?? 0,
      // The streak starts as it was and jumps once the coins are in
      streak: won ? Math.max(0, battle.streak - 1) : battle.streak,
      ...(battle.mode === 'arcade' ? { runWins: battle.runWins } : {}),
      // As the streak, it starts as it was
      ...(answer.rare
        ? { rare: { ...answer.rare.progress, wins: answer.rare.progress.wins - 1 } }
        : {}),
      ...(lines.length ? { berries: lines } : {}),
      ...(answer.streakProtected ? { streakProtected: true } : {}),
      ...(battle.mode === 'wild' && (won || caught) ? { wild: this.wildView(battle, caught) } : {}),
      ...(battle.leader ? { gym: gymView(battle, answer.gym) } : {}),
      ...(battle.league && answer.league
        ? { league: { ...battle.league, end: answer.league } }
        : {}),
      ...(battle.tournament && answer.tournament
        ? { tournament: { ...battle.tournament, end: answer.tournament } }
        : {}),
    };
    this.result.set(view);
    this.render();
    const card = this.el('card');
    await this.go(
      gsap
        .timeline()
        .fromTo(
          card,
          { opacity: 0, y: 40 },
          { opacity: 1, y: 0, duration: 0.3, ease: 'back.out(1.8)' },
        ),
    );
    this.play('stamp');
    if (caught) {
      this.celebrate(view.wild!);
      this.settle(answer);
    } else if (won) {
      await this.pay(answer, card, view.money);
      if (battle.leader || battle.league || battle.tournament) {
        this.play('record');
      } else if (trainer) {
        this.result.set({
          ...view,
          streak: battle.streak,
          ...(answer.rare ? { rare: answer.rare.progress } : {}),
        });
        this.render();
        this.feedback.pop(this.el('racha'), 1.5);
        this.play('record');
      }
    }
    await this.wait(1200);
  }

  /** What is told, once it is over, of a berry eaten in the battle by [member] */
  eatenBerry(
    { berry, left, holds, returned }: EatenBerry,
    member: BattleMember,
  ): Pick<BerryView, 'key' | 'params'> {
    const key = returned
      ? holds
        ? 'back'
        : 'backToBag'
      : holds
        ? left > 1
          ? 'many'
          : left
            ? 'one'
            : 'last'
        : left > 1
          ? 'manyLeft'
          : left
            ? 'oneLeft'
            : 'none';
    return {
      key: `battleBerries.${key}`,
      params: {
        item: this.itemName(berry),
        name: member.nickname || this.species(member.pokemonId),
        count: left,
      },
    };
  }

  /** What is told, once it is over, of an item `member` has taken from a wild one */
  private wonItem({ itemId, money }: WonItem, member: BattleMember): BerryView {
    return {
      item: itemId,
      key: money === undefined ? 'battleWon.kept' : 'battleWon.paid',
      params: {
        item: this.itemName(itemId),
        name: member.nickname || this.species(member.pokemonId),
        count: (money ?? 0).toLocaleString(this.language.language()),
      },
    };
  }

  /** The same of the item the wild one held as it was caught */
  private heldByCaught({ id, money }: CaughtItem, battle: Battle): BerryView {
    return {
      item: id,
      key: money === null ? 'battleWon.held' : 'battleWon.heldPaid',
      params: {
        item: this.itemName(id),
        name: this.species(battle.rival.members[battle.rival.active].pokemonId),
        count: (money ?? 0).toLocaleString(this.language.language()),
      },
    };
  }

  /** The wild one as it came, whatever the moves did to it */
  private wildView(battle: Battle, caught?: BattleCatch): WildView {
    const { pokemonId, shiny, level, types } = battle.rival.members[battle.rival.active];
    const species = this.species(pokemonId);
    const { copy, quantity, reputationGained, earned } = caught ?? {};
    return {
      pokemonId,
      name: caught ? species : species.toLocaleUpperCase(),
      image: battleSprite(pokemonId, { shiny }),
      shiny,
      level,
      types: this.catalog()?.species[pokemonId] ?? types,
      ...(caught && {
        caught: {
          rarity: rarityOf(pokemonId, captureRateOf(pokemonId) ?? 0),
          isNew: !!copy && quantity === 1,
          copy: copy ? quantity! : null,
          // A unique one that is already owned gives nothing
          full: !copy && !!reputationGained,
          earned: earned!,
        },
      }),
    };
  }

  private celebrate({ shiny, caught }: WildView): void {
    this.play(CELEBRATIONS[caught!.rarity].jingle);
    if (shiny) {
      this.play('shiny');
    }
    const scene = this.el('caught');
    if (scene) {
      this.burst(scene, 'sides', ['#ffd84a', '#ffffff', '#f2b942'], 0.7);
    }
  }

  /** The coins fly to the wallet of the title bar, which counts them as they land */
  private async pay(answer: TurnResponse, from: HTMLElement, money: number): Promise<void> {
    const wallet = this.money.target();
    if (!money || !wallet) {
      this.settle(answer);
      return;
    }
    const hold = this.money.hold();
    this.settle(answer);
    const start = pageCenter(from);
    const end = pageCenter(wallet);
    const timeline = gsap.timeline();
    this.document.querySelectorAll('[data-bt="coin"]').forEach((coin, index) => {
      const middle = {
        x: (start.x + end.x) / 2 + (Math.random() - 0.5) * 90,
        y: Math.min(start.y, end.y) - 60 - Math.random() * 50,
      };
      const flight = { p: 0 };
      timeline.set(
        coin,
        { x: start.x - 11, y: start.y - 11, opacity: 1, scale: 0.4 },
        index * 0.07,
      );
      timeline.to(
        flight,
        {
          p: 1,
          duration: this.calm() ? 0.01 : 0.55,
          ease: 'power2.in',
          onUpdate: () => {
            const p = flight.p;
            const u = 1 - p;
            gsap.set(coin, {
              x: u * u * start.x + 2 * u * p * middle.x + p * p * end.x - 11,
              y: u * u * start.y + 2 * u * p * middle.y + p * p * end.y - 11,
              scale: 0.4 + 0.8 * Math.sin(p * Math.PI) + 0.3 * p,
              rotation: p * 540,
            });
          },
          onComplete: () => {
            gsap.set(coin, { opacity: 0 });
            this.play('tin', index);
            hold.step(index, COINS);
            if (!this.calm()) {
              gsap.fromTo(
                wallet,
                { scale: 1 },
                { scale: 1.18, duration: 0.06, yoyo: true, repeat: 1 },
              );
            }
          },
        },
        index * 0.07,
      );
    });
    try {
      await this.go(timeline);
    } finally {
      hold.release();
    }
  }

  private evolutionSprites({ index, from, to }: EventOf<'evolution'>): {
    from: string;
    to: string;
  } {
    const { shiny } = this.shown()!.player.members[index];
    return { from: battleSprite(from, { shiny }), to: battleSprite(to, { shiny }) };
  }

  /** Those of the evolution and, for the battlefield behind it, the new one from the back */
  private evolutionImages(event: EventOf<'evolution'>): string[] {
    const { from, to } = this.evolutionSprites(event);
    const { shiny } = this.shown()!.player.members[event.index];
    return [from, to, battleSprite(event.to, { shiny, back: true })];
  }

  /** What one of the Camp got: its level and, if it evolved, the same scene as one of the team */
  private async tellCamp(one: CampGrowth): Promise<void> {
    const { shiny, nickname, pokemonId, evolvedTo, shed, level } = one;
    const name = (nickname || this.species(pokemonId)).toLocaleUpperCase();
    this.play('levelup');
    await this.say('battle.levelUp', { name, level });
    await this.wait(1200);
    if (evolvedTo === undefined) {
      return;
    }
    const sprites = {
      from: battleSprite(pokemonId, { shiny }),
      to: battleSprite(evolvedTo, { shiny }),
    };
    await this.bring([sprites.from, sprites.to]);
    await this.morph({
      ...sprites,
      done: false,
      fromName: name,
      toName: this.species(evolvedTo).toLocaleUpperCase(),
    });
    await this.tellEvolved(name, evolvedTo, shed);
  }

  private async evolve(event: EventOf<'evolution'>, final: BattleMember): Promise<void> {
    const member = this.shown()!.player.members[event.index];
    const view: EvolutionView = {
      ...this.evolutionSprites(event),
      done: false,
      fromName: (member.nickname || this.species(event.from)).toLocaleUpperCase(),
      toName: this.species(event.to).toLocaleUpperCase(),
    };
    await this.morph(view, () => {
      // In hard its new stats are those of its real level, not of the one it fights at
      const maxHp = final.realLevel === undefined ? event.after.hp : final.maxHp;
      this.patchMember(event.index, { pokemonId: event.to, maxHp });
    });
    await this.tellEvolved(view.fromName, event.to, event.shed);
    await this.showStats({
      kind: 'evolution',
      title: this.text('battle.nowIs', { name: view.fromName, evolution: view.toName }),
      subtitle: this.text('battle.statsNew'),
      rows: statRows(event.before, event.after),
    });
    gsap.to(this.el('rays'), { opacity: 0, duration: 0.6 });
  }

  private async tellEvolved(name: string, to: number, shed: number | undefined): Promise<void> {
    await this.say('battle.evolved', { name, evolution: this.species(to).toLocaleUpperCase() });
    if (shed) {
      await this.say('battle.shed', { name: this.species(shed).toLocaleUpperCase() });
    }
  }

  /** The silhouettes take turns ever faster, and the new species is revealed. It cannot be stopped */
  private async morph(view: EvolutionView, revealed: () => void = () => undefined): Promise<void> {
    this.stats.set(null);
    this.evolution.set(view);
    this.message.set('');
    this.render();
    const before = this.el('evoA');
    const after = this.el('evoB');
    const rays = this.el('rays');
    gsap.set(after, { opacity: 0 });
    gsap.set(this.el('stamp'), { opacity: 0 });
    await this.go(
      gsap.timeline().fromTo(this.el('evolayer'), { opacity: 0 }, { opacity: 1, duration: 0.4 }),
    );
    await this.say('battle.evolving', { name: view.fromName });
    gsap.set([before, after], { filter: 'brightness(0) invert(1)' });
    gsap.to(rays, { opacity: 0.8, scale: 1.2, rotation: 180, duration: 4, ease: 'none' });
    const timeline = gsap.timeline();
    for (let time = 0, length = 0.5, step = 0; time < 3.6; step++) {
      const [out, into] = step % 2 ? [before, after] : [after, before];
      const tick = step;
      timeline
        .to(out, { opacity: 0, scale: 0.85, duration: length * 0.45 }, time)
        .to(into, { opacity: 1, scale: 1, duration: length * 0.45 }, time)
        .call(
          () => {
            this.play('exptick', Math.min(24, tick));
            if (tick % 3 === 0) {
              this.feedback.sparks(before, ['#ffffff', '#9ad8ff', '#ffd84a'], 10, 'star');
            }
          },
          [],
          time,
        );
      time += length;
      length = Math.max(0.07, length * 0.8);
    }
    this.releaseMusic = this.sound.holdMusic('evolution');
    this.play('evo');
    if (this.calm()) {
      timeline.timeScale(20);
    }
    await this.go(timeline);
    this.stopMusic();
    this.feedback.flash(this.el('overlay'), '#ffffff', 1, 0.6);
    this.evolution.set({ ...view, done: true });
    revealed();
    this.render();
    const colors = ['#ff7a1a', '#ffd84a', '#ffffff'];
    await this.go(
      gsap
        .timeline()
        .set(before, { opacity: 0 })
        .set(after, { opacity: 1, scale: 1 })
        .to(after, { filter: 'brightness(1) invert(0)', duration: 0.5 }, 0.1)
        .call(
          () => {
            this.play('jLeg');
            this.play('cry', -3);
            this.feedback.vibrate([30, 40, 60]);
            this.burst(after, 'stars', colors, 1.4);
            this.burst(after, 'sides', colors, 1);
          },
          [],
          0.1,
        )
        .fromTo(
          this.el('stamp'),
          { opacity: 0, scale: 2.4, rotation: -14 },
          { opacity: 1, scale: 1, rotation: -6, duration: 0.22, ease: 'back.out(2.2)' },
          0.5,
        )
        .call(() => this.play('stamp'), [], 0.62),
    );
  }

  private async showStats(stats: StatsView): Promise<void> {
    this.stats.set(stats);
    this.render();
    const timeline = gsap.timeline().from(this.el('statcard'), {
      y: 16,
      opacity: 0,
      duration: this.calm() ? 0.01 : 0.25,
      ease: 'back.out(2)',
    });
    this.root.querySelectorAll('[data-delta]').forEach((row, index) => {
      const at = 0.25 + index * 0.12;
      timeline.from(row, { scale: 0, opacity: 0, duration: 0.18, ease: 'back.out(3)' }, at);
      timeline.call(() => this.play('tin', index * 2), [], at);
    });
    await this.go(timeline);
  }

  private popMenu(): Promise<void> {
    this.play('select');
    return this.go(
      gsap.timeline().from(this.root.querySelectorAll('[data-menu] button'), {
        x: 40,
        opacity: 0,
        duration: this.calm() ? 0.01 : 0.25,
        stagger: 0.06,
        ease: 'back.out(2)',
      }),
    );
  }

  /** Comes out of the ball with a white flash */
  private appear(image: HTMLElement): Promise<void> {
    return this.go(
      gsap
        .timeline()
        .fromTo(
          image,
          { scale: 0, filter: 'brightness(8)' },
          { scale: 1, duration: this.calm() ? 0.01 : 0.35, ease: 'back.out(2)' },
        )
        .to(image, { filter: 'brightness(1)', duration: 0.3 })
        .call(() => this.play('cry'), [], 0.25),
    );
  }

  private throwBall(side: SideId): Promise<void> {
    const rival = side === 'RIVAL';
    const ball = this.el('ball');
    const scene = this.el('scene');
    const target = this.rel(this.wrap(side), scene);
    const size = ball.offsetWidth || 26;
    const from = rival
      ? { x: scene.clientWidth + 20, y: -10 }
      : { x: -30, y: scene.clientHeight * 0.62 };
    const to = { x: target.x, y: target.y + target.h * 0.32 };
    const flight = { p: 0 };
    return this.go(
      gsap
        .timeline()
        .call(() => this.play('throw'))
        .set(ball, {
          opacity: 1,
          x: from.x - size / 2,
          y: from.y - size / 2,
          rotation: 0,
          scale: 1,
        })
        .to(flight, {
          p: 1,
          duration: this.calm() ? 0.01 : 0.55,
          ease: 'none',
          onUpdate: () => {
            const p = flight.p;
            const x = from.x + (to.x - from.x) * p;
            const y = from.y + (to.y - from.y) * p - 4 * (rival ? 60 : 150) * p * (1 - p);
            gsap.set(ball, { x: x - size / 2, y: y - size / 2, rotation: 720 * p });
          },
        })
        .to(ball, { y: '-=18', duration: 0.12, ease: 'power1.out' })
        .to(ball, { y: '+=18', duration: 0.14, ease: 'bounce.out' })
        .call(() => {
          this.play('ballOpen');
          this.feedback.flash(this.el('overlay'), '#ffffff', 0.55, 0.22);
          this.burst(ball, 'stars', ['#ffffff', '#ffd84a', '#9ad8ff'], 0.5);
        })
        .to(ball, { opacity: 0, scale: 1.6, duration: 0.15 }),
    );
  }

  /** The red ray that takes a Pokémon back */
  private recall(side: SideId): Promise<void> {
    const scene = this.el('scene');
    const image = this.image(side);
    const beam = this.el('beam');
    const at = this.rel(this.wrap(side), scene);
    const rival = side === 'RIVAL';
    const x = rival ? scene.clientWidth + 10 : -10;
    const y = rival ? -10 : scene.clientHeight * 0.62;
    return this.go(
      gsap
        .timeline()
        .call(() => this.play('beam'))
        .set(beam, {
          x: at.x,
          y: at.y,
          width: Math.hypot(x - at.x, y - at.y),
          rotation: (Math.atan2(y - at.y, x - at.x) * 180) / Math.PI,
          scaleX: 0,
          opacity: 1,
        })
        .to(beam, { scaleX: 1, duration: 0.18, ease: 'power2.out' })
        .to(
          image,
          {
            filter: 'brightness(0) sepia(1) saturate(6) hue-rotate(-40deg) brightness(1.4)',
            duration: 0.15,
          },
          0.05,
        )
        .to(image, { scale: 0, opacity: 0, duration: 0.3, ease: 'power2.in' }, 0.25)
        .to(beam, { opacity: 0, duration: 0.2 }),
    );
  }

  private slideBox(name: string, from: number, out = false): Promise<void> {
    const box = this.el(name);
    const timeline = gsap.timeline();
    if (out) {
      timeline.to(box, { x: from, opacity: 0, duration: 0.3, ease: 'power2.in' });
    } else {
      timeline.fromTo(
        box,
        { x: from, opacity: 0 },
        { x: 0, opacity: 1, duration: this.calm() ? 0.01 : 0.35, ease: 'back.out(1.4)' },
      );
    }
    return this.go(timeline);
  }

  private async drain(side: SideId, to: number): Promise<void> {
    const bar = { v: this.active(side).hp };
    await this.go(
      gsap.timeline().to(bar, {
        v: to,
        duration: Math.min(1.1, 0.04 * Math.abs(bar.v - to) + 0.25),
        ease: 'none',
        onUpdate: () => this.patch(side, { hp: Math.round(bar.v) }),
      }),
    );
    this.patch(side, { hp: to });
    if (side === 'PLAYER' && to > 0 && to / this.active(side).maxHp <= 0.2) {
      this.play('lowhp');
      this.sound.play('lowhp', 0, 0.32);
    }
  }

  private playMove(side: SideId, move: string): Promise<boolean> {
    return this.hold(this.animations.playMove(move, this.stage(side), this.abort.signal));
  }

  /** The own effect of something that happens to a side, or its blow on the other one */
  private playEffect(id: EffectId, side: SideId): Promise<boolean> {
    return this.hold(this.animations.playEffect(id, this.stage(side), this.abort.signal));
  }

  /** What holds a Pokémon hurts it each turn (`n`) or lets it go, if that has an animation */
  private async playTrap(side: SideId, part: 'n' | 'free'): Promise<void> {
    const trap = this.traps[side];
    if (trap) {
      const stage = this.stage(this.other(side));
      await this.animations.playOwn(`${trap}:${part}`, stage, this.abort.signal);
      this.check();
    }
  }

  /** What a move left on a Pokémon does to it at the end of a turn */
  private playLeft(part: string, side: SideId): Promise<boolean> {
    const stage = this.stage(this.other(side));
    return this.hold(this.animations.playOwn(part, stage, this.abort.signal));
  }

  private playStatus(
    side: SideId,
    status: BattleStatus,
    moment: StatusMoment = 'start',
  ): Promise<boolean> {
    const { signal } = this.abort;
    return this.hold(this.animations.playStatus(status, this.stage(side), signal, moment));
  }

  private stage(attacker: SideId): Stage {
    return {
      root: this.el('scene'),
      attacker: this.image(attacker),
      defender: this.image(this.other(attacker)),
      attackerIsRival: attacker === 'RIVAL',
    };
  }

  private burst(
    element: Element,
    style: 'stars' | 'sides',
    colors: string[],
    amount: number,
  ): void {
    if (this.calm()) {
      return;
    }
    const origin = screenOrigin(element);
    const shots =
      style === 'stars'
        ? [
            { origin, particleCount: 35, spread: 360, startVelocity: 15, gravity: 0, ticks: 70 },
            { origin, particleCount: 20, spread: 360, startVelocity: 7, gravity: 0, ticks: 110 },
          ]
        : [0, 1].map((x) => ({
            origin: { x, y: origin.y },
            particleCount: 50,
            angle: x ? 125 : 55,
            spread: 55,
            startVelocity: 22.5,
          }));
    for (const shot of shots) {
      this.confetti.fire({
        ...shot,
        particleCount: Math.round(shot.particleCount * amount),
        colors,
        shapes: [style === 'stars' ? 'star' : 'circle'],
        zIndex: 2000,
      });
    }
  }

  /** Words rising from the top of an element */
  private float(element: Element, text: string, tone: FloatTone, rise: number): void {
    this.floats = (this.floats + 1) % 3;
    const anchor = this.el(`float${this.floats}`);
    const at = this.rel(element, this.root);
    anchor.style.left = `${at.x}px`;
    anchor.style.top = `${at.y - at.h / 2}px`;
    anchor.replaceChildren();
    this.feedback.float(anchor, text, tone, rise);
  }

  private rel(element: Element, to: HTMLElement): { x: number; y: number; w: number; h: number } {
    const base = to.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    const zoom = base.width / (to.offsetWidth || base.width) || 1;
    return {
      x: (box.left + box.width / 2 - base.left) / zoom,
      y: (box.top + box.height / 2 - base.top) / zoom,
      w: box.width / zoom,
      h: box.height / zoom,
    };
  }

  private async say(key: TranslationKey, params?: TranslationParams): Promise<void> {
    await this.type(this.text(key, params));
  }

  /** Stops what was being written, whose sequence goes on */
  private stopTyping(): void {
    this.typing();
    this.typed();
  }

  private tellAtOnce(text: string): void {
    this.stopTyping();
    this.message.set(text);
  }

  /** Letter by letter, then time to read it */
  private async type(text: string): Promise<void> {
    this.stopTyping();
    if (this.calm()) {
      this.message.set(text);
      return this.wait(450);
    }
    let length = 0;
    this.message.set('');
    await new Promise<void>((resolve) => {
      this.typed = resolve;
      this.typing = this.clock.every(TYPE_MS / this.store.speed(), () => {
        this.message.set(text.slice(0, ++length));
        if (length >= text.length) {
          this.typing();
          resolve();
        }
      });
    });
    this.check();
    await this.wait(READ_MS);
  }

  private async wait(ms: number): Promise<void> {
    const pause = (this.calm() ? Math.min(ms, 120) : ms) / this.store.speed();
    await new Promise<void>((resolve) => this.clock.after(pause, resolve));
    this.check();
  }

  /** Time to read something that stays still, which is not cut short when less moves */
  private async read(ms: number): Promise<void> {
    await new Promise<void>((resolve) => this.clock.after(ms / this.store.speed(), resolve));
    this.check();
  }

  private go(timeline: gsap.core.Timeline): Promise<void> {
    return this.hold(
      new Promise<void>((resolve) => void timeline.eventCallback('onComplete', () => resolve())),
    );
  }

  private async hold<T>(work: Promise<T>): Promise<T> {
    const answer = await work;
    this.check();
    return answer;
  }

  private check(): void {
    if (this.abort.signal.aborted) {
      throw STOP;
    }
  }

  private async guard(sequence: () => Promise<void>): Promise<void> {
    try {
      await sequence();
    } catch (error) {
      ignoreStop(error);
    }
  }

  private text(key: TranslationKey, params?: TranslationParams): string {
    return this.language.translate(key, params);
  }

  private play(effect: SoundEffect, semitones = 0): void {
    this.sound.play(effect, semitones);
  }

  private stopMusic(): void {
    this.releaseMusic?.();
    this.releaseMusic = null;
  }

  private species(id: number): string {
    return this.names.get(id) ?? `#${id}`;
  }

  private active(side: SideId): BattleMember {
    const battle = this.shown()!;
    const team = side === 'PLAYER' ? battle.player : battle.rival;
    return team.members[team.active];
  }

  private sideName(side: SideId): string {
    return this.name(this.active(side));
  }

  private other(side: SideId): SideId {
    return side === 'PLAYER' ? 'RIVAL' : 'PLAYER';
  }

  private withMember(
    battle: Battle,
    side: SideId,
    index: number,
    changes: Partial<BattleMember>,
  ): Battle {
    const team = side === 'PLAYER' ? 'player' : 'rival';
    const members = battle[team].members.map((member, i) =>
      i === index ? { ...member, ...changes } : member,
    );
    return { ...battle, [team]: { ...battle[team], members } };
  }

  private patch(side: SideId, changes: Partial<BattleMember>): void {
    const battle = this.shown()!;
    const index = (side === 'PLAYER' ? battle.player : battle.rival).active;
    this.shown.set(this.withMember(battle, side, index, changes));
  }

  private patchMember(index: number, changes: Partial<BattleMember>): void {
    this.shown.set(this.withMember(this.shown()!, 'PLAYER', index, changes));
  }

  private el(name: string): HTMLElement {
    return this.root.querySelector<HTMLElement>(`[data-bt="${name}"]`)!;
  }

  private wrap(side: SideId): HTMLElement {
    return this.el(side === 'PLAYER' ? 'me' : 'foe');
  }

  private boxOf(side: SideId): string {
    return side === 'PLAYER' ? 'mebox' : 'foebox';
  }

  private image(side: SideId): HTMLImageElement {
    return this.wrap(side).querySelector('img')!;
  }

  private hide(names: string[]): void {
    for (const name of names) {
      if (name === 'foe' || name === 'me') {
        gsap.set(this.el(name).querySelector('img'), { scale: 0 });
      } else {
        gsap.set(this.el(name), { opacity: 0 });
      }
    }
  }

  private resetSide(side: SideId): void {
    gsap.set(this.wrap(side), { clearProps: 'overflow' });
    gsap.set(this.image(side), { clearProps: 'transform,opacity,filter,transformOrigin' });
    gsap.set(this.el(this.boxOf(side)), { clearProps: 'transform,opacity,boxShadow' });
  }
}

type ExperienceEvent = EventOf<'experience'> | EventOf<'levelUp'>;

/** [first] and the events that go with it: what the rest of the team gets of the same rival */
function experienceOf(first: EventOf<'experience'>, rest: BattleEvent[]): ExperienceEvent[] {
  const gains: ExperienceEvent[] = [first];
  const seen = new Set([first.index]);
  for (const event of rest) {
    if (event.type !== 'experience' && event.type !== 'levelUp') {
      break;
    }
    // Twice the same one is what another rival gives
    if (event.type === 'experience') {
      if (seen.has(event.index)) {
        break;
      }
      seen.add(event.index);
    }
    gains.push(event);
  }
  return gains;
}

/** Something the item of `side` does as it uses a move, or the item itself used as one */
function ownItem(
  event: BattleEvent | undefined,
  side: SideId,
): event is EventOf<'item'> | EventOf<'itemMoved'> {
  return (
    (event?.type === 'item' && event.side === side) ||
    (event?.type === 'itemMoved' && event.emptied === side && event.side === side)
  );
}

function musicOf({ friend, leader, league, trainer }: Battle): Music {
  return friend ? 'friend' : leader || league ? 'leader' : trainer ? 'trainer' : 'wild';
}

function gymView({ mode, leader, medal, rival }: Battle, win?: GymWin): GymView {
  return {
    ...(mode === 'weekly' ? { weekly: true } : {}),
    leader: leader!,
    medal: medal!,
    win: win ?? null,
    beaten: rival.members.filter(({ hp }) => hp <= 0).length,
    all: rival.members.length,
  };
}

/** The battle without what the entry abilities show on screen */
function beforeEntry(battle: Battle): Battle {
  const formed = (battle.events ?? []).flatMap((event) =>
    event.type === 'form' ? event.side : [],
  );
  const clean = (team: Battle['player'], side: SideId) => ({
    ...team,
    members: team.members.map((member, index) => ({
      ...member,
      // That of the rival is not known until it is told, as Frisk does
      ...(side === 'RIVAL' && { heldItem: undefined }),
      stages: {},
      lasting: [],
      transformedInto: undefined,
      // The one it is in from before stays: that of a plate
      ...(formed.includes(side) && index === team.active && { sprite: undefined }),
      // What has been spent on the way in is still held until it is told
      ...(battle.events?.length && member.spentItem
        ? { heldItem: member.spentItem, spentItem: undefined }
        : {}),
    })),
  });
  return { ...battle, player: clean(battle.player, 'PLAYER'), rival: clean(battle.rival, 'RIVAL') };
}

/** What is left on a side once these are gone */
const without = <T extends object>(all: T | undefined, gone: { id: string }[]): T =>
  Object.fromEntries(
    Object.entries(all ?? {}).filter(([id]) => gone.every((it) => it.id !== id)),
  ) as T;

function ignoreStop(error: unknown): void {
  if (error !== STOP) {
    throw error;
  }
}
