import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslationKey } from '../../i18n/translations';
import { PokemonArtworkComponent } from '../../shared/PokemonArtwork/pokemon-artwork';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../../shared/TypeLabel/type-label';
import { SoundService } from '../../sound/sound.service';
import { CaptureStore } from '../../store/capture.store';
import { CONFETTI } from '../CircleCatch/capture-animator';
import { CALM_MOTION } from '../../shared/reduced-motion';
import { rarityKey, rarityOf } from '../rarity';
import { WildEncounter } from '../wild-encounter';
import { nextSpot, REFLEX_ATTEMPTS, REFLEX_LEVELS, Spot, waitMs } from './reflex-rules';
import { reflexScene } from './reflex-scene';

/**
 * `ready`: waiting for the player to start. `playing`: the Pokémon hides and shows up.
 * `landed`: it was tapped enough times, and stays caught once the API saves it.
 */
type Phase = 'ready' | 'playing' | 'landed' | 'fled';

/** What happened to the last appearance, or to a key pressed with nothing in sight */
type Feedback = 'hit' | 'escaped' | 'early';

/** Capture minigame: the wild Pokémon shows up here and there, to be tapped before it hides */
@Component({
  selector: 'app-reflex-catch',
  templateUrl: './reflex-catch.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PokemonArtworkComponent, TypeLabelComponent],
  host: {
    class: 'flex min-w-0 flex-col',
    '(document:keydown.enter)': 'tapByKey($event)',
    '(document:keydown.space)': 'tapByKey($event)',
  },
})
export class ReflexCatchComponent {
  protected readonly captureStore = inject(CaptureStore);
  protected readonly encounter = inject(WildEncounter);
  private readonly sound = inject(SoundService);
  private readonly confetti = inject(CONFETTI);
  private readonly calmMotion = inject(CALM_MOTION);

  private readonly target = viewChild<ElementRef<HTMLElement>>('target');

  protected readonly phase = signal<Phase>('ready');
  protected readonly visible = signal(false);
  protected readonly spot = signal<Spot | null>(null);
  protected readonly hits = signal(0);
  protected readonly attempts = signal(REFLEX_ATTEMPTS);
  private readonly feedback = signal<Feedback | null>(null);
  /** The last appearance was tapped, which leaves a ring where it was */
  protected readonly burst = computed(() => !this.visible() && this.feedback() === 'hit');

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
    const feedback = this.feedback();
    return feedback ? `reflex.${feedback}` : 'reflex.wait';
  });

  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(this.sound.holdMusic('whack'));
    this.encounter.arrived.pipe(takeUntilDestroyed()).subscribe(() => this.meet());
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  private meet(): void {
    clearTimeout(this.timer);
    this.visible.set(false);
    this.spot.set(null);
    this.hits.set(0);
    this.attempts.set(REFLEX_ATTEMPTS);
    this.feedback.set(null);
    this.phase.set('ready');
  }

  protected start(): void {
    if (!this.level() || this.phase() !== 'ready' || this.encounter.searching()) {
      return;
    }
    this.phase.set('playing');
    this.hide();
  }

  private tap(): void {
    const pokemon = this.encounter.wild();
    const level = this.level();
    if (!pokemon || !level || !this.visible()) {
      return;
    }
    this.hits.update((count) => count + 1);
    this.feedback.set('hit');
    if (this.hits() < level.appearances) {
      this.sound.play('hit');
      this.hide();
      return;
    }

    clearTimeout(this.timer);
    this.visible.set(false);
    this.phase.set('landed');
    this.sound.play('caught');
    if (!this.calmMotion()) {
      this.confetti.fire({ particleCount: 90, spread: 75, origin: { y: 0.55 } });
    }
    void this.encounter.capture(pokemon.id);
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
      !!target.closest('a, button, input, select, textarea, summary, dialog, [tabindex]');
    if (elsewhere || this.phase() !== 'playing') {
      return;
    }
    // Space would scroll the page, and Enter would also click the target
    event.preventDefault();
    if ((event as KeyboardEvent).repeat) {
      return;
    }
    if (this.visible()) {
      this.tap();
    } else {
      this.feedback.set('early');
      this.hide();
    }
  }

  /** Keeps the Pokémon out of sight for a while */
  private hide(): void {
    this.visible.set(false);
    this.later(waitMs(), () => this.appear());
  }

  private appear(): void {
    const level = this.level();
    if (!level) {
      return;
    }
    this.spot.set(nextSpot(this.spot()));
    this.visible.set(true);
    this.sound.play('cursor');
    this.later(level.visibleMs, () => this.escape());
  }

  private escape(): void {
    this.attempts.update((left) => left - 1);
    if (this.attempts() > 0) {
      this.feedback.set('escaped');
      this.sound.play('miss');
      this.hide();
      return;
    }
    this.visible.set(false);
    this.phase.set('fled');
    this.sound.play('fled');
    this.encounter.escape();
  }

  private later(milliseconds: number, run: () => void): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(run, milliseconds);
  }
}
