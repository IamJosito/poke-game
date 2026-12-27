import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslationKey } from '../../i18n/translations';
import { ImagePreloaderService } from '../../services/image-preloader.service';
import { LanguageService } from '../../services/language.service';
import { FeedbackService, FloatTone } from '../../shared/Feedback/feedback.service';
import { ArcadePillsComponent } from '../../Arcade/ArcadePills/arcade-pills';
import { GameFrameComponent } from '../../shared/GameFrame/game-frame';
import { PHONE_SCREEN } from '../../shared/phone-screen';
import { PokemonArtworkComponent } from '../../shared/PokemonArtwork/pokemon-artwork';
import { PageClock } from '../../shared/Standby/page-clock';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../../shared/TypeLabel/type-label';
import { SoundService } from '../../sound/sound.service';
import { CaptureStore } from '../../store/capture.store';
import { artworkUrl } from '../../transformer/pokemon.transformer';
import { HeartsComponent } from '../Hearts/hearts';
import { RoundEndComponent } from '../RoundEnd/round-end';
import { rarityKey, rarityOf } from '../rarity';
import { WildEncounter } from '../wild-encounter';
import {
  Appearance,
  DECOY_DELAY_MS,
  DECOY_SHARE,
  decoySpot,
  nextSpot,
  reactionGrade,
  REFLEX_ATTEMPTS,
  REFLEX_LEVELS,
  reflexPlan,
  Spot,
  waitMs,
} from './reflex-rules';
import { reflexScene } from './reflex-scene';

/**
 * `ready`: waiting for the player to start. `playing`: the Pokémon hides and shows up.
 * `landed`: it was tapped enough times, and stays caught once the API saves it.
 */
type Phase = 'ready' | 'playing' | 'landed' | 'fled';

/** What happened to the last appearance, or to a key pressed with nothing in sight */
type Outcome = 'hit' | 'escaped' | 'almost' | 'early' | 'wise' | 'careful';

/** What is drawn where something happened: words, and the squash and ring of a tap */
type Effect = {
  id: number;
  spot: Spot;
  words: string;
  tone: FloatTone;
  /** Taps in a row, on the effect of a tap */
  combo: number | null;
};

/** Voltorb, which looks like a ball that could be tapped */
const DECOY_ID = 100;

/** Capture minigame: the wild Pokémon shows up here and there, to be tapped before it hides */
@Component({
  selector: 'app-reflex-catch',
  templateUrl: './reflex-catch.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    PokemonArtworkComponent,
    TypeLabelComponent,
    RoundEndComponent,
    HeartsComponent,
    GameFrameComponent,
    ArcadePillsComponent,
  ],
  // Global, as the floating words are added by hand
  styleUrl: '../minigame-fx.scss',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'block min-w-0',
    '(document:keydown.enter)': 'tapByKey($event)',
    '(document:keydown.space)': 'tapByKey($event)',
  },
})
export class ReflexCatchComponent {
  protected readonly captureStore = inject(CaptureStore);
  protected readonly encounter = inject(WildEncounter);
  private readonly sound = inject(SoundService);
  private readonly feedback = inject(FeedbackService);
  private readonly languages = inject(LanguageService);
  private readonly preloader = inject(ImagePreloaderService);

  private readonly target = viewChild<ElementRef<HTMLElement>>('target');
  private readonly decoy = viewChild<ElementRef<HTMLElement>>('decoy');
  private readonly zone = viewChild<ElementRef<HTMLElement>>('zone');
  private readonly flash = viewChild<ElementRef<HTMLElement>>('flash');
  private readonly anchor = viewChild<ElementRef<HTMLElement>>('anchor');
  private readonly hearts = viewChild('hearts', { read: ElementRef });
  private readonly mon = viewChild<ElementRef<HTMLElement>>('mon');
  private readonly rays = viewChild<ElementRef<HTMLElement>>('rays');
  protected readonly monElement = computed(() => this.mon()?.nativeElement ?? null);
  protected readonly raysElement = computed(() => this.rays()?.nativeElement ?? null);

  protected readonly phone = inject(PHONE_SCREEN)();
  /** The Pokémon at rest in the scene, and bigger once it is caught */
  protected readonly layouts = this.phone
    ? {
        wild: { top: '46%', box: 200, art: 150 },
        won: { top: '46%', box: 240, art: 136 },
      }
    : {
        wild: { top: '46%', box: 260, art: 200 },
        won: { top: '46%', box: 380, art: 215 },
      };
  /** The last artwork that arrived, or that took too long to keep the player waiting */
  private readonly drawn = signal<string | null>(null);
  /** The Pokémon is only in sight for a moment, so the game does not start without its artwork */
  protected readonly drawing = computed(() => {
    const url = this.encounter.wild()?.artworkUrl;
    return url !== undefined && url !== this.drawn();
  });
  protected readonly canStart = computed(
    () =>
      !this.encounter.caught() &&
      this.phase() === 'ready' &&
      !this.encounter.searching() &&
      !this.drawing(),
  );
  protected readonly phase = signal<Phase>('ready');
  protected readonly visible = signal(false);
  protected readonly spot = signal<Spot | null>(null);
  protected readonly hits = signal(0);
  protected readonly attempts = signal(REFLEX_ATTEMPTS);
  private readonly outcome = signal<Outcome | null>(null);
  /** Where the decoy is, or was, and whether it is in sight */
  protected readonly decoyAt = signal<Spot | null>(null);
  protected readonly decoyVisible = signal(false);
  protected readonly combo = signal(0);
  private readonly effect = signal<Effect | null>(null);
  /** A list, so each effect is a new element and its animations start over */
  protected readonly effects = computed(() => {
    const effect = this.effect();
    return effect ? [effect] : [];
  });
  protected readonly maxAttempts = REFLEX_ATTEMPTS;
  protected readonly decoyArtwork = artworkUrl(DECOY_ID);

  protected readonly scene = computed(() => reflexScene(this.encounter.detail()?.types ?? []));
  protected readonly rarity = computed(() => {
    const detail = this.encounter.detail();
    return detail ? rarityOf(detail.id, detail.captureRate) : null;
  });
  protected readonly level = computed(() => {
    const rarity = this.rarity();
    return rarity ? REFLEX_LEVELS[rarity] : null;
  });
  /** One mark for each tap needed, filled as the player lands them */
  protected readonly progress = computed(() =>
    Array.from({ length: this.level()?.appearances ?? 0 }, (_, index) => index < this.hits()),
  );

  protected readonly rarityKey = rarityKey;
  protected readonly turnKey = computed((): TranslationKey => {
    if (this.visible()) {
      return 'reflex.now';
    }
    const outcome = this.outcome();
    return outcome && !this.decoyVisible() ? `reflex.${outcome}` : 'reflex.wait';
  });

  private readonly clock = inject(PageClock);
  private timer: (() => void) | undefined;
  /** For a decoy that joins the Pokémon late */
  private decoyTimer: (() => void) | undefined;
  private plan: Appearance[] = [];
  private step = 0;
  private shownAt = 0;
  private effectId = 0;

  constructor() {
    inject(DestroyRef).onDestroy(this.sound.holdMusic('whack'));
    this.encounter.arrived.pipe(takeUntilDestroyed()).subscribe(() => this.meet());
    inject(DestroyRef).onDestroy(() => this.clearTimers());
    effect(() => {
      const url = this.encounter.wild()?.artworkUrl;
      if (url) {
        void this.waitForArtwork(url);
      }
    });
    // The words and sparks start from the element, so they wait for it to be drawn
    afterRenderEffect(() => {
      const anchor = this.anchor()?.nativeElement;
      if (anchor) {
        untracked(() => this.celebrate(anchor));
      }
    });
  }

  private async waitForArtwork(url: string): Promise<void> {
    await this.preloader.preload([url, this.decoyArtwork], { concurrency: 2 });
    if (this.encounter.wild()?.artworkUrl === url) {
      this.drawn.set(url);
    }
  }

  private meet(): void {
    this.clearTimers();
    this.visible.set(false);
    this.decoyVisible.set(false);
    this.spot.set(null);
    this.decoyAt.set(null);
    this.hits.set(0);
    this.combo.set(0);
    this.attempts.set(REFLEX_ATTEMPTS);
    this.outcome.set(null);
    this.effect.set(null);
    this.phase.set('ready');
  }

  protected start(): void {
    const level = this.level();
    if (!level || !this.canStart()) {
      return;
    }
    this.plan = reflexPlan(level.appearances, level.decoys);
    this.step = 0;
    this.phase.set('playing');
    this.hide();
  }

  private tap(): void {
    const pokemon = this.encounter.wild();
    const level = this.level();
    if (!pokemon || !level || !this.visible()) {
      return;
    }
    const milliseconds = Math.round(this.clock.now() - this.shownAt);
    const grade = reactionGrade(milliseconds);
    this.hits.update((count) => count + 1);
    this.combo.update((count) => count + 1);
    this.outcome.set('hit');

    this.sound.play('hit', Math.min(this.combo() * 2, 12));
    if (grade === 'zap') {
      this.sound.play('rayo', 0, 0.06);
    }
    this.feedback.vibrate([30]);
    const zone = this.zone()?.nativeElement;
    if (zone) {
      this.feedback.hitStop(zone);
    }
    this.mark(
      this.spot()!,
      this.languages.translate(`reflex.${grade}`, { ms: milliseconds }),
      grade === 'zap' ? 'gold' : 'normal',
      this.combo(),
    );

    if (this.hits() < level.appearances) {
      this.hide();
      return;
    }
    this.clearTimers();
    this.visible.set(false);
    this.decoyVisible.set(false);
    this.phase.set('landed');
    void this.encounter.capture(pokemon.id);
  }

  /** The decoy was tapped: an attempt is lost, and the combo with it */
  private tapDecoy(): void {
    if (!this.decoyVisible()) {
      return;
    }
    this.sound.play('decoy');
    this.feedback.vibrate([80, 40, 80]);
    const flash = this.flash()?.nativeElement;
    const zone = this.zone()?.nativeElement;
    if (flash) {
      this.feedback.flash(flash, '#d6362f', 0.4);
    }
    if (zone) {
      this.feedback.shake(zone, 10);
    }
    this.mark(this.decoyAt()!, this.languages.translate('reflex.fooled'), 'red');
    this.lose('careful');
  }

  protected pressDecoy(event: PointerEvent): void {
    if (event.button === 0) {
      event.preventDefault();
      this.tapDecoy();
    }
  }

  protected activateDecoy(event: MouseEvent): void {
    if (event.detail === 0) {
      this.tapDecoy();
    }
  }

  /** A finger or the main button of the mouse counts as soon as it goes down */
  protected press(event: PointerEvent): void {
    if (event.button === 0) {
      event.preventDefault();
      this.tap();
    }
  }

  /** A click without a pointer, as screen readers do; the rest were counted by `press` */
  protected activate(event: MouseEvent): void {
    if (event.detail === 0) {
      this.tap();
    }
  }

  /**
   * Space or Enter taps the Pokémon in sight. With nothing in sight it waits all over
   * again, so pressing the key nonstop does not catch it. On any other control the key
   * belongs to that control.
   */
  protected tapByKey(event: Event): void {
    const target = event.target;
    const elsewhere =
      target instanceof Element &&
      !this.target()?.nativeElement.contains(target) &&
      !this.decoy()?.nativeElement.contains(target) &&
      !!target.closest('a, button, input, select, textarea, summary, dialog, [tabindex]');
    if (elsewhere || this.phase() !== 'playing') {
      return;
    }
    // Space would scroll the page, and Enter would also click the target
    event.preventDefault();
    if ((event as KeyboardEvent).repeat) {
      return;
    }
    // A key cannot aim: with the Pokémon in sight it goes to it, and alone to the decoy
    const onDecoy = target instanceof Node && !!this.decoy()?.nativeElement.contains(target);
    if (this.decoyVisible() && (onDecoy || !this.visible())) {
      this.tapDecoy();
    } else if (this.visible()) {
      this.tap();
    } else {
      this.outcome.set('early');
      this.hide();
    }
  }

  /** Keeps everything out of sight for a while */
  private hide(): void {
    this.visible.set(false);
    this.decoyVisible.set(false);
    this.decoyTimer?.();
    this.later(waitMs(), () => this.appear());
  }

  private appear(): void {
    const level = this.level();
    if (!level) {
      return;
    }
    // Once the plan is over, after some got away, only the Pokémon comes back
    const kind = this.plan[this.step++] ?? 'target';
    this.sound.play('cursor');
    if (kind === 'decoy') {
      this.decoyAt.set(nextSpot(this.decoyAt() ?? this.spot()));
      this.decoyVisible.set(true);
      this.later(level.visibleMs * DECOY_SHARE, () => this.ignored());
      return;
    }
    const spot = nextSpot(this.spot());
    this.spot.set(spot);
    this.visible.set(true);
    this.shownAt = this.clock.now();
    this.later(level.visibleMs, () => this.escape());
    if (kind === 'both') {
      this.decoyAt.set(decoySpot(spot));
      if (Math.random() < 0.5) {
        this.decoyVisible.set(true);
      } else {
        this.decoyTimer = this.clock.after(DECOY_DELAY_MS, () => this.decoyVisible.set(true));
      }
    }
  }

  /** A decoy left alone until it goes */
  private ignored(): void {
    this.outcome.set('wise');
    this.mark(this.decoyAt()!, this.languages.translate('reflex.wise'), 'normal');
    this.hide();
  }

  private escape(): void {
    const almost = this.level()?.appearances === this.hits() + 1;
    if (this.attempts() > 1) {
      this.sound.play('miss');
    }
    this.lose(almost ? 'almost' : 'escaped');
  }

  /** An attempt is gone: the game goes on, or the Pokémon runs away */
  private lose(outcome: Outcome): void {
    this.attempts.update((left) => left - 1);
    this.combo.set(0);
    const hearts = this.hearts()?.nativeElement;
    if (hearts) {
      this.feedback.pop(hearts);
    }
    if (this.attempts() > 0) {
      this.outcome.set(outcome);
      this.hide();
      return;
    }
    this.clearTimers();
    this.visible.set(false);
    this.decoyVisible.set(false);
    this.phase.set('fled');
    this.encounter.escape();
  }

  private mark(spot: Spot, words: string, tone: FloatTone, combo: number | null = null): void {
    this.effect.set({ id: ++this.effectId, spot, words, tone, combo });
  }

  private celebrate(anchor: HTMLElement): void {
    const effect = this.effect();
    if (!effect) {
      return;
    }
    this.feedback.float(anchor, effect.words, effect.tone);
    if (effect.combo !== null) {
      this.feedback.sparks(anchor, this.scene().sparks, 16 + 4 * effect.combo);
    }
  }

  private later(milliseconds: number, run: () => void): void {
    this.timer?.();
    this.timer = this.clock.after(milliseconds, run);
  }

  private clearTimers(): void {
    this.timer?.();
    this.decoyTimer?.();
  }
}
