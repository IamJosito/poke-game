import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  InjectionToken,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslationKey } from '../../i18n/translations';
import { roleOf } from '../../models/auth.model';
import { LanguageService } from '../../services/language.service';
import { SessionStorageService } from '../../services/session-storage.service';
import { SoundService } from '../../sound/sound.service';
import { PokemonArtworkComponent } from '../../shared/PokemonArtwork/pokemon-artwork';
import { ArcadePillsComponent } from '../../Arcade/ArcadePills/arcade-pills';
import { GameFrameComponent } from '../../shared/GameFrame/game-frame';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../../shared/phone-screen';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../../shared/TypeLabel/type-label';
import { CaptureStore } from '../../store/capture.store';
import { InventoryStore, RescueOutcome } from '../../store/inventory.store';
import { EffectStore } from '../../store/effect.store';
import { BallDialogComponent } from './BallDialog/ball-dialog';
import { QuickShopComponent } from './QuickShop/quick-shop';
import { ballCount, BallInventoryService } from './ball-inventory.service';
import { ballSpriteUrl, SURE_BALL, throwAnimation } from './balls/ball-catalog';
import { BallAnimation, BallDefinition } from './balls/ball.model';
import { BATTLE_THROW, BattleThrowTarget, CatchEncounter } from './battle-target';
import { CaptureAnimator, Motion, Ring, Stage, TENSION_SECONDS } from './capture-animator';
import { VIBRATE } from '../../shared/Feedback/effects-tokens';
import { FeedbackService } from '../../shared/Feedback/feedback.service';
import { RoundEndComponent } from '../RoundEnd/round-end';
import {
  catchChance,
  difficulty,
  Difficulty,
  fleeChance,
  LEGENDARY_VIBRATION,
  MISS_VIBRATION,
  ringSeconds,
  rollShiny,
  rollThrow,
  SHINY_CHANCE,
  streakAfter,
  streakBonus,
  streakIntensity,
  ThrowQuality,
  THROW_FEEDBACK,
  throwPitch,
  throwQuality,
  weaknessBonus,
} from './capture-rules';
import { WildEncounter } from '../wild-encounter';
import { ArcadeStore } from '../../store/arcade.store';
import { fleeChanceWith } from '../wild-weights';
import { Rarity, rarityOf } from '../rarity';
import { habitatOf } from './habitat';
import { Temper, temperOf } from './temper';
import {
  clampDrag,
  IDEAL_FLICK,
  isThrow,
  landingPoint,
  Point,
  releaseVelocity,
  Sample,
} from './throw-physics';
import { pagePoint } from '../../shared/page-zoom';

/** Chance of a shiny wild Pokémon in the arcade, which can be changed for events or tests */
export const SHINY_ODDS = new InjectionToken<number>('SHINY_ODDS', {
  factory: () => SHINY_CHANCE,
});

/** `landed`: the ball closed over the Pokémon, which stays caught once the API saves it */
type Phase = 'aiming' | 'flying' | 'catching' | 'landed' | 'fled';

/** What the last throw did, until the next one */
type Feedback = 'brokeFree' | 'missed' | 'tooSoft';

/** A Pokémon that gets away after this many shakes was nearly caught */
const ALMOST_SHAKES = 3;
const BREAK_VIBRATION = [60];
/** Pixels past a ring that still count as inside it: a bit of help that is not drawn */
const RING_MARGIN = 16;

/** In a battle, where the box of HP is on top of the scene */
const BATTLE_LAYOUTS = {
  wide: {
    wild: { top: '45%', box: 230, art: 183, plat: { top: '62%', width: 330, height: 76 } },
    won: { top: '46%', box: 380, art: 183, plat: { top: '62%', width: 330, height: 76 } },
  },
  phone: {
    wild: { top: '44%', box: 180, art: 108, plat: { top: '58%', width: 230, height: 58 } },
    won: { top: '46%', box: 300, art: 108, plat: { top: '58%', width: 230, height: 58 } },
  },
};

/** Out of 100, and never 0 while there is any HP left */
function percentOf({ left, max }: { left: number; max: number }): number {
  return Math.max(1, Math.round((left / max) * 100));
}

const RING_COLORS: Record<Difficulty, string> = {
  easy: '#2ecc71',
  medium: '#f1c40f',
  hard: '#f7941d',
  extreme: '#e8403a',
};

/**
 * Capture minigame: the trainer flicks a ball at a wild Pokémon that moves around, with a
 * circle closing over it. Landing inside a small circle makes a better throw.
 */
@Component({
  selector: 'app-circle-catch',
  templateUrl: './circle-catch.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    PokemonArtworkComponent,
    TypeLabelComponent,
    BallDialogComponent,
    QuickShopComponent,
    RoundEndComponent,
    GameFrameComponent,
    PgIconComponent,
    ArcadePillsComponent,
  ],
  host: {
    class: 'block min-w-0',
    '(document:keydown.enter)': 'throwByKey($event)',
    '(document:keydown.space)': 'throwByKey($event)',
  },
})
export class CircleCatchComponent {
  protected readonly captureStore = inject(CaptureStore);
  private readonly languages = inject(LanguageService);
  protected readonly language = this.languages.language;
  private readonly animator = inject(CaptureAnimator);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly inventory = inject(BallInventoryService);
  protected readonly ballCount = ballCount;
  private readonly inventoryStore = inject(InventoryStore);
  private readonly effects = inject(EffectStore);
  private readonly sound = inject(SoundService);
  private readonly shinyOdds = inject(SHINY_ODDS);
  private readonly session = inject(SessionStorageService);
  private readonly vibrate = inject(VIBRATE);
  private readonly feedbackFx = inject(FeedbackService);

  /** The whole card, with the landscape behind it */
  private readonly zone = viewChild<ElementRef<HTMLElement>>('zone');
  private readonly scene = viewChild<ElementRef<HTMLElement>>('scene');
  private readonly ballElement = viewChild<ElementRef<HTMLElement>>('ballElement');
  private readonly ballButton = viewChild<ElementRef<HTMLButtonElement>>('ballButton');
  private readonly anchor = viewChild<ElementRef<HTMLElement>>('anchor');
  private readonly mover = viewChild<ElementRef<HTMLElement>>('mover');
  private readonly target = viewChild<ElementRef<HTMLElement>>('target');
  private readonly rays = viewChild<ElementRef<HTMLElement>>('rays');
  protected readonly targetElement = computed(() => this.target()?.nativeElement ?? null);
  protected readonly raysElement = computed(() => this.rays()?.nativeElement ?? null);
  private readonly overlay = viewChild<ElementRef<HTMLElement>>('overlay');
  private readonly ringElement = viewChild<ElementRef<HTMLElement>>('ring');

  protected readonly encounter: CatchEncounter = inject(WildEncounter);
  /** The battle it is played in the middle of, if any: the server decides what each throw does */
  protected readonly battle = inject(BATTLE_THROW, { optional: true });
  private readonly arcade = inject(ArcadeStore);
  /** In the arcade the balls are not spent */
  protected readonly free = this.encounter.mode === 'arcade';
  protected readonly phone = inject(PHONE_SCREEN)();
  /** The Pokémon wins in a night scene, bigger */
  protected readonly won = computed(() => this.encounter.closing() === 'won');
  /**
   * Where everything hangs in the scene, as fractions of it and in pixels of the design, which are
   * the same for the Pokémon, the platform and the ring on any size of the scene
   */
  protected readonly layouts = this.battle
    ? BATTLE_LAYOUTS[this.phone ? 'phone' : 'wide']
    : this.phone
      ? {
          wild: { top: '36%', box: 180, art: 105, plat: { top: '52%', width: 230, height: 58 } },
          won: { top: '46%', box: 240, art: 136, plat: { top: '52%', width: 230, height: 58 } },
        }
      : {
          wild: { top: '42%', box: 230, art: 135, plat: { top: '58%', width: 330, height: 76 } },
          won: { top: '46%', box: 380, art: 215, plat: { top: '58%', width: 330, height: 76 } },
        };
  /** The balls that can be picked */
  protected readonly offered = computed(() =>
    this.free ? this.inventory.free() : this.inventory.owned(),
  );
  private readonly picked = signal(this.inventory.lastThrown());
  private readonly chosen = computed(() => this.battle?.ball() ?? this.picked());
  /** The ball in the hand: the one chosen while there is any left, or else the first one left */
  protected readonly ball = computed(() => {
    const chosen = this.chosen();
    const offered = this.offered();
    return offered.includes(chosen) || !offered.length ? chosen : offered[0];
  });
  /** Units left of the ball in the hand; `null` in the arcade, where they are not counted */
  protected readonly ballsLeft = computed(() =>
    this.free ? null : (this.inventory.counts().get(this.ball().name) ?? 0),
  );
  /** Not a ball left in the story mode, so a rescue ball is asked for */
  protected readonly outOfBalls = computed(
    () =>
      !this.free &&
      !this.battle &&
      this.inventoryStore.loaded() &&
      this.inventoryStore.ballCount() === 0,
  );
  /** What came of the last rescue: once today's are spent, it is time for the arcade */
  protected readonly rescue = signal<RescueOutcome | 'asking' | null>(null);
  /** What the rescue message says, if anything */
  protected readonly rescueNotice = computed(() => {
    const rescue = this.rescue();
    if (rescue === 'asking') {
      return 'asking';
    }
    if (this.outOfBalls()) {
      return rescue?.status ?? 'asking';
    }
    return rescue?.status === 'granted' ? 'granted' : null;
  });
  protected readonly rescuesLeft = computed(() => {
    const rescue = this.rescue();
    return rescue && rescue !== 'asking' ? rescue.rescuesLeft : 0;
  });
  /** What went wrong and, if it can be asked again, how */
  protected readonly problem = computed(
    (): { text: TranslationKey; retry: (() => void) | null } | null => {
      if (this.battle) {
        return null;
      }
      const loadError = this.captureStore.loadError();
      if (loadError) {
        return { text: loadError, retry: () => this.captureStore.reload() };
      }
      const saveError = this.captureStore.saveError();
      if (saveError) {
        return { text: saveError, retry: null };
      }
      const failed = this.failedId();
      if (failed) {
        return { text: 'errors.loadDetail', retry: () => this.lookFor(failed) };
      }
      return this.encounter.searchFailed()
        ? { text: 'errors.encounter', retry: () => this.search() }
        : null;
    },
  );
  /** The second action asks again for what failed instead of looking for another one */
  protected readonly retryable = computed(
    () => !!this.problem()?.retry || this.rescueNotice() === 'failed',
  );
  /** The ball can be changed, or bought when none is left, only while aiming */
  protected readonly canChange = computed(
    () => !this.caught() && this.phase() === 'aiming' && !this.encounter.closing(),
  );
  protected readonly canSearch = computed(
    () =>
      !this.encounter.closing() &&
      this.available().length > 0 &&
      this.phase() !== 'flying' &&
      this.phase() !== 'catching' &&
      !this.searching() &&
      !this.savingNow(),
  );
  private readonly savingNow = computed(() => {
    const id = this.wild()?.id;
    return id !== undefined && this.captureStore.savingIds().includes(id);
  });
  protected readonly choosing = signal(false);
  /** Some dialog to choose the ball is open, here or over the battle */
  private readonly inDialog = computed(() => this.choosing() || !!this.battle?.picking());
  /** What is left of the HP of the one in the battle, from 1 to 100 */
  protected readonly hpPercent = computed(() => (this.battle ? percentOf(this.battle.hp()) : null));
  /** The quick shop over the minigame, to buy balls without leaving it */
  protected readonly shopping = signal(false);
  /**
   * The last ball thrown, drawn until the throw is over: spending the last one of a kind would
   * otherwise put the next ball left in the hand while it is still flying
   */
  private readonly thrown = signal<BallDefinition | null>(null);
  /** The ball drawn in the hand and in the air */
  protected readonly ballSprite = computed(() =>
    ballSpriteUrl((this.phase() !== 'aiming' && this.thrown()) || this.ball()),
  );
  protected readonly phase = signal<Phase>('aiming');
  /** Throws already made at the current Pokémon */
  private readonly throws = signal(0);
  protected readonly lastQuality = signal<ThrowQuality['name'] | null>(null);
  /** It fled after the three shakes, the closest there is to a catch */
  protected readonly almost = signal(false);
  protected readonly feedback = signal<Feedback | null>(null);
  /** Nice or better throws in a row, kept from one Pokémon to the next */
  protected readonly streak = signal(0);
  /** Extra bonus the streak gives, as a percentage */
  protected readonly streakPercent = computed(() =>
    Math.round((streakBonus(this.streak()) - 1) * 100),
  );

  protected readonly wild = this.encounter.wild;
  protected readonly wildDetail = this.encounter.detail;
  protected readonly available = this.encounter.available;
  protected readonly caught = this.encounter.caught;
  /** The trainer already has it, so it is shown from the start, not as a surprise */
  protected readonly owned = this.encounter.owned;
  protected readonly searching = this.encounter.searching;
  protected readonly failedId = this.encounter.failedId;
  protected readonly search = this.encounter.search;
  protected readonly lookFor = this.encounter.lookFor;

  /** Where the wild Pokémon is found, which sets the landscape */
  protected readonly habitat = computed(() => habitatOf(this.wildDetail()?.types ?? []));

  protected readonly temper = computed(() => {
    const detail = this.wildDetail();
    return detail ? temperOf(detail.id, detail.captureRate) : null;
  });
  /** How hard the next catch is before aiming, which colours the ring */
  protected readonly difficulty = computed(() => {
    const detail = this.wildDetail();
    const bonus = this.battle ? weaknessBonus(this.battle.hp()) : 1;
    return detail ? difficulty(catchChance(detail.captureRate, bonus)) : null;
  });
  protected readonly ringColor = computed(() => RING_COLORS[this.difficulty() ?? 'easy']);
  protected readonly rarity = computed((): Rarity | null => {
    const detail = this.wildDetail();
    return detail ? rarityOf(detail.id, detail.captureRate) : null;
  });
  /** In the arcade, rolled as each Pokémon shows up; in the story mode the server decides */
  private readonly shinyRoll = signal(false);
  /** An admin with «always shiny» on meets every Pokémon shiny */
  private alwaysShiny(): boolean {
    const user = this.session.user();
    return roleOf(user) === 'ADMIN' && user?.alwaysShiny === true;
  }
  private readonly shinyArtwork = computed(
    () =>
      this.wildDetail()?.sprites.find(({ game }) => game === 'games.officialArtwork')?.shiny ??
      null,
  );
  /** Only the species with a shiny picture can be shiny */
  protected readonly shiny = computed(
    () => (this.free ? this.shinyRoll() : this.encounter.wildShiny()) && !!this.shinyArtwork(),
  );
  /** The wild Pokémon as it is drawn, in its shiny colours when it is shiny */
  protected readonly drawn = computed(() => {
    const pokemon = this.wild();
    const shiny = this.shinyArtwork();
    return pokemon && shiny && this.shiny() ? { ...pokemon, artworkUrl: shiny } : pokemon;
  });
  protected readonly qualityKey = (name: Exclude<ThrowQuality['name'], 'normal'>): TranslationKey =>
    `capture.${name}`;
  protected readonly difficultyKey = (level: Difficulty): TranslationKey => `capture.${level}`;
  protected readonly feedbackKey = (feedback: Feedback): TranslationKey => `capture.${feedback}`;
  protected readonly temperKey = (temper: Temper): TranslationKey =>
    temper === 'wild' ? 'capture.untamed' : `capture.${temper}`;

  private ring: Ring | null = null;
  private motion: Motion | null = null;
  /** The finger or mouse holding the ball */
  private drag: { pointer: number; start: Point; offset: Point; samples: Sample[] } | null = null;
  private destroyed = false;

  constructor() {
    this.effects.show();
    this.encounter.arrived.pipe(takeUntilDestroyed()).subscribe(() => this.meet());
    // The tune of the throws, more epic the longer the streak; that of the battle goes on
    if (!this.battle) {
      const releaseMusic = this.sound.holdMusic('throw');
      effect(() => {
        // In the arcade the streak of the game counts, the one of the minigames without throws too
        const intensity = streakIntensity(this.free ? this.arcade.gameCaptures() : this.streak());
        untracked(() => this.sound.setIntensity(intensity));
      });
      this.destroyRef.onDestroy(() => {
        this.sound.setIntensity(0);
        releaseMusic();
      });
    }
    if (!this.free) {
      this.inventoryStore.show();
    }
    // With no ball left, one rescue ball is asked for each time
    effect(() => {
      if (this.outOfBalls() && untracked(this.rescue) !== 'asking') {
        untracked(() => void this.askForRescue());
      }
    });
    // Once today's rescue balls are spent, the quick shop opens by itself
    effect(() => {
      if (this.rescueNotice() === 'spent') {
        untracked(() => this.shopping.set(true));
      }
    });
    // A ring closes whenever there is one on screen; its speed depends on the species
    afterRenderEffect((onCleanup) => {
      const element = this.ringElement()?.nativeElement;
      const detail = this.wildDetail();
      if (element && detail) {
        const ring = this.animator.startRing(element, ringSeconds(detail.captureRate));
        this.ring = ring;
        onCleanup(() => ring.stop());
      }
    });
    // The Pokémon moves while it is wild; how much depends on the species
    afterRenderEffect((onCleanup) => {
      const scene = this.scene()?.nativeElement;
      const mover = this.mover()?.nativeElement;
      const detail = this.wildDetail();
      const temper = this.temper();
      if (scene && mover && detail && temper) {
        const speed = detail.stats.find(({ name }) => name === 'speed')?.value ?? 0;
        const motion = this.animator.startMovement(scene, mover, temper, speed);
        this.motion = motion;
        onCleanup(() => motion.stop());
      }
    });
    // Hands the keyboard to the ball whenever it can be thrown and nothing else holds it.
    // It loses the focus on every throw, and "Look for another" would keep it
    afterRenderEffect(() => {
      const button = this.ballButton()?.nativeElement;
      const ready =
        !!this.wildDetail() && this.phase() === 'aiming' && !this.inDialog() && !this.searching();
      const focused = document.activeElement;
      if (button && ready && (focused === document.body || focused?.matches('[data-another]'))) {
        button.focus({ preventScroll: true });
      }
    });
    this.destroyRef.onDestroy(() => (this.destroyed = true));
  }

  private meet(): void {
    const stage = this.stage();
    if (stage) {
      this.animator.reset(stage);
      this.animator.rest(stage.mover);
    }
    this.throws.set(0);
    if (this.free) {
      this.shinyRoll.set(this.alwaysShiny() || rollShiny(this.shinyOdds));
    }
    this.lastQuality.set(null);
    this.feedback.set(null);
    this.almost.set(false);
    this.phase.set('aiming');
    this.motion?.resume();
  }

  /** Asks for a rescue ball; a failed request can be tried again from its message */
  protected async askForRescue(): Promise<void> {
    this.rescue.set('asking');
    this.rescue.set(await this.inventoryStore.rescue());
  }

  /** Asks again for what failed */
  protected retry(): void {
    const problem = this.problem();
    if (problem?.retry) {
      problem.retry();
    } else {
      void this.askForRescue();
    }
  }

  /** Without balls the quick shop opens, as there is nothing to choose from */
  protected changeBall(): void {
    if (this.battle) {
      this.battle.picking.set(true);
    } else if (this.outOfBalls()) {
      this.shopping.set(true);
    } else {
      this.choosing.set(true);
    }
  }

  protected choose(ball: BallDefinition): void {
    this.picked.set(ball);
    this.choosing.set(false);
  }

  /** The way back: to the battle, unless a ball is on its way, or to the list of minigames */
  protected leave(): void {
    if (!this.battle || (this.phase() === 'aiming' && !this.drag)) {
      this.encounter.stop();
    }
  }

  protected grab(event: PointerEvent): void {
    if (!this.canThrow()) {
      return;
    }
    event.preventDefault();
    // Keeps receiving the drag outside the ball; missing in the test DOM
    (event.target as Element).setPointerCapture?.(event.pointerId);
    const start = pagePoint(event);
    this.drag = {
      pointer: event.pointerId,
      start,
      offset: { x: 0, y: 0 },
      samples: [{ ...start, time: event.timeStamp }],
    };
    this.feedback.set(null);
  }

  protected pull(event: PointerEvent): void {
    const stage = this.stage();
    if (this.drag?.pointer !== event.pointerId || !stage) {
      return;
    }
    const { start, samples } = this.drag;
    const at = pagePoint(event);
    const moved = { x: at.x - start.x, y: at.y - start.y };
    this.drag.offset = clampDrag(moved, stage.scene.clientWidth / 2);
    samples.push({ ...at, time: event.timeStamp });
    this.animator.drag(stage.ball, this.drag.offset);
  }

  protected letGo(event: PointerEvent): void {
    if (this.drag?.pointer !== event.pointerId) {
      return;
    }
    this.pull(event);
    const { offset, samples } = this.drag;
    this.drag = null;
    const velocity = releaseVelocity(samples);
    if (isThrow(velocity)) {
      void this.throwBall(offset, velocity);
    } else {
      this.dropDrag('tooSoft');
    }
  }

  protected dropDrag(feedback: Feedback | null = null): void {
    this.drag = null;
    const stage = this.stage();
    if (stage) {
      this.feedback.set(feedback);
      if (feedback === 'tooSoft') {
        this.sound.play('tooSoft');
      }
      void this.animator.snapBack(stage.ball);
    }
  }

  /**
   * Space or Enter, on the ball or with nothing focused: a throw straight ahead, which still
   * has to be timed. On any other control the key belongs to that control.
   */
  protected throwByKey(event: Event): void {
    const target = event.target;
    const elsewhere =
      target instanceof Element &&
      !this.ballElement()?.nativeElement.contains(target) &&
      !!target.closest('a, button, input, select, textarea, summary, dialog, [tabindex]');
    if (elsewhere || this.inDialog() || this.drag || !this.canThrow()) {
      return;
    }
    // Space would scroll the page
    event.preventDefault();
    // A key held down throws only once
    if (!(event as KeyboardEvent).repeat) {
      void this.throwBall({ x: 0, y: 0 }, { x: 0, y: -IDEAL_FLICK });
    }
  }

  private canThrow(): boolean {
    return (
      this.phase() === 'aiming' &&
      !this.searching() &&
      !this.isCaught() &&
      !!this.wildDetail() &&
      (this.ballsLeft() ?? 1) > 0
    );
  }

  private isCaught(): boolean {
    return !!this.wild() && this.caught();
  }

  /**
   * The flight is aimed on release, but it is on arrival that the Pokémon has to be there
   * and the size of the ring counts. Then the outcome is rolled and acted out. A Master Ball goes
   * straight to the Pokémon, which waits for it, and always catches it.
   */
  private async throwBall(from: Point, velocity: Point): Promise<void> {
    const pokemon = this.wild();
    const detail = this.wildDetail();
    const anchor = this.anchor()?.nativeElement;
    const stage = this.stage();
    if (!pokemon || !detail || !anchor || !stage) {
      return;
    }

    const ball = this.ball();
    const animation = throwAnimation(ball, this.effects.effectFor(ball.name));
    this.thrown.set(ball);
    const sure = ball === SURE_BALL;
    if (sure) {
      this.motion?.pause();
    }
    const aim = this.animator.offset(stage.ball, sure ? stage.mover : anchor);
    const landing = sure
      ? { x: aim.x + from.x, y: aim.y + from.y }
      : landingPoint(from, velocity, -(aim.y + from.y));
    this.inventory.remember(ball);
    if (!this.free && !this.battle && !this.inventory.unlimited()) {
      void this.inventoryStore.throwBall(ball.name);
      const rescue = this.rescue();
      if (rescue !== 'asking' && rescue?.status === 'granted') {
        this.rescue.set(null);
      }
    }
    this.phase.set('flying');
    this.feedback.set(null);
    this.lastQuality.set(null);
    this.throws.update((count) => count + 1);
    this.sound.play('throw');

    await this.animator.fly(stage, animation, from, landing);
    if (this.destroyed) {
      return;
    }

    const gap = this.animator.offset(stage.ball, stage.mover);
    const distance = Math.hypot(gap.x, gap.y);
    const ringRadius = this.layouts.wild.box / 2;
    if (!sure && distance > ringRadius + RING_MARGIN) {
      this.streak.set(0);
      this.sound.play('miss');
      this.vibrate(MISS_VIBRATION);
      const told = this.battle?.throwAt(ball, 'missed');
      await this.animator.miss(stage, landing);
      if (await told) {
        this.battle?.done();
        return;
      }
      this.animator.rest(stage.ball);
      this.feedback.set('missed');
      this.phase.set('aiming');
      return;
    }

    const ringSize = this.ring?.size() ?? 1;
    const insideRing = distance <= ringSize * ringRadius + RING_MARGIN;
    const quality = throwQuality(insideRing ? ringSize : 1);
    if (this.battle) {
      await this.throwInBattle(this.battle, stage, ball, landing, quality);
      return;
    }
    const streak = streakAfter(this.streak(), quality.name);
    this.streak.set(streak);
    const bonus = quality.bonus * streakBonus(streak);
    const outcome = rollThrow(sure ? 1 : catchChance(detail.captureRate, bonus));
    const fled =
      !outcome.caught &&
      Math.random() < fleeChanceWith(fleeChance(detail.captureRate), this.encounter.berries());
    this.motion?.pause();
    this.lastQuality.set(quality.name);
    this.phase.set('catching');
    this.sound.play('hit');
    this.vibrate(THROW_FEEDBACK[quality.name].vibration);
    if (streak) {
      this.sound.play('goodThrow', throwPitch(quality.name, streak));
    }

    await this.animator.impact(stage, animation, quality.name);
    await this.animator.absorb(stage, animation, landing);
    await this.shake(stage, animation, outcome.shakes);

    if (outcome.caught) {
      // No celebration for a player who has left, but the Pokémon is still theirs
      if (!this.destroyed) {
        if (this.rarity() === 'legendary') {
          this.vibrate(LEGENDARY_VIBRATION);
        }
        await this.animator.celebrate(stage, animation);
      }
      this.animator.reset(stage);
      this.animator.rest(stage.mover);
      this.phase.set('landed');
      void this.encounter.capture(pokemon.id, ball.name);
      if (this.shiny() && !this.destroyed) {
        this.sound.play('shiny');
        void this.animator.sparkle(stage);
      }
      return;
    }

    this.streak.set(0);
    this.sound.play('breakOut');
    await this.animator.breakOut(stage);
    if (fled) {
      this.vibrate(BREAK_VIBRATION);
      this.feedbackFx.flash(stage.overlay);
      if (outcome.shakes >= ALMOST_SHAKES) {
        this.almost.set(true);
        this.sound.play('casi');
        const shout = this.languages.translate('capture.almostShout');
        this.feedbackFx.float(stage.mover, shout, 'gold');
      }
      this.phase.set('fled');
      this.encounter.escape();
      return;
    }
    this.animator.reset(stage);
    this.motion?.resume();
    this.feedback.set('brokeFree');
    this.phase.set('aiming');
  }

  /**
   * The same throw in the middle of a battle, where good throws in a row count nothing. The server is
   * asked as soon as the ball hits, so leaving halfway does not undo it, and what came of it is acted
   * out. If it could not be asked nothing has happened, and the ball is back in the hand.
   */
  private async throwInBattle(
    battle: BattleThrowTarget,
    stage: Stage,
    ball: BallDefinition,
    landing: Point,
    quality: ThrowQuality,
  ): Promise<void> {
    const animation = throwAnimation(ball, this.effects.effectFor(ball.name));
    const told = battle.throwAt(ball, quality.name);
    this.motion?.pause();
    this.lastQuality.set(quality.name);
    this.phase.set('catching');
    this.sound.play('hit');
    this.vibrate(THROW_FEEDBACK[quality.name].vibration);
    if (quality.name !== 'normal') {
      this.sound.play('goodThrow', throwPitch(quality.name, 1));
    }
    await this.animator.impact(stage, animation, quality.name);
    await this.animator.absorb(stage, animation, landing);
    const outcome = await told;
    if (this.destroyed) {
      return;
    }
    if (!outcome) {
      this.animator.reset(stage);
      this.motion?.resume();
      this.lastQuality.set(null);
      this.phase.set('aiming');
      return;
    }
    await this.shake(stage, animation, outcome.shakes);
    if (this.destroyed) {
      return;
    }
    if (outcome.caught) {
      if (this.rarity() === 'legendary') {
        this.vibrate(LEGENDARY_VIBRATION);
      }
      await this.animator.celebrate(stage, animation);
    } else {
      this.sound.play('breakOut');
      await this.animator.breakOut(stage);
    }
    battle.done();
  }

  /** The ball on the ground, with the Pokémon inside */
  private async shake(stage: Stage, animation: BallAnimation, times: number): Promise<void> {
    await this.animator.shake(
      stage,
      animation,
      times,
      () => this.sound.play('shake'),
      () => {
        this.sound.hush(TENSION_SECONDS);
        this.sound.play('heartbeat');
      },
    );
  }

  private stage(): Stage | null {
    const scene = this.zone()?.nativeElement;
    const ball = this.ballElement()?.nativeElement;
    const mover = this.mover()?.nativeElement;
    const target = this.target()?.nativeElement;
    const overlay = this.overlay()?.nativeElement;
    return scene && ball && mover && target && overlay
      ? { scene, ball, mover, target, overlay }
      : null;
  }
}
