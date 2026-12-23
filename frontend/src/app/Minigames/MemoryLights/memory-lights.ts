import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
  viewChildren,
  ViewEncapsulation,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LanguageService } from '../../services/language.service';
import { ArcadePillsComponent } from '../../Arcade/ArcadePills/arcade-pills';
import { FeedbackService } from '../../shared/Feedback/feedback.service';
import { GameFrameComponent } from '../../shared/GameFrame/game-frame';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../../shared/phone-screen';
import { PokemonArtworkComponent } from '../../shared/PokemonArtwork/pokemon-artwork';
import { PageClock } from '../../shared/Standby/page-clock';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../../shared/TypeLabel/type-label';
import { SoundEffect } from '../../sound/sound-effects';
import { SoundService } from '../../sound/sound.service';
import { CaptureStore } from '../../store/capture.store';
import { RoundEndComponent } from '../RoundEnd/round-end';
import { HeartsComponent } from '../Hearts/hearts';
import { rarityKey, rarityOf } from '../rarity';
import { WildEncounter } from '../wild-encounter';
import {
  MEMORY_ATTEMPTS,
  MEMORY_LEVELS,
  nearMiss,
  patternTiming,
  randomPattern,
} from './memory-rules';

/**
 * `ready`: waiting for the player to ask for the pattern. `landed`: the pattern was
 * repeated, and the Pokémon stays caught once the API saves it.
 */
type Phase = 'ready' | 'showing' | 'repeating' | 'landed' | 'fled';

type Light = { column: 0 | 1 | 2; row: 0 | 1 | 2; sound: SoundEffect; color: string };

/**
 * Two on the left, one in the middle and two on the right, numbered as the design does: each keeps
 * its own colour and note
 */
const LIGHTS: readonly Light[] = [
  { column: 0, row: 0, sound: 'light1', color: '#cf2a41' },
  { column: 2, row: 0, sound: 'light4', color: '#22b862' },
  { column: 1, row: 1, sound: 'light3', color: '#f6c532' },
  { column: 0, row: 2, sound: 'light2', color: '#3f7be0' },
  { column: 2, row: 2, sound: 'light5', color: '#a05be0' },
];

/** The panel of the lights and the Pokémon in the scene, as in the design */
const WIDE = {
  geometry: { width: 380, height: 230, light: 84, bottom: 22 },
  wild: { top: '30%', box: 180, art: 140 },
  won: { top: '46%', box: 380, art: 215 },
};
const PHONE = {
  geometry: { width: 290, height: 190, light: 70, bottom: 18 },
  wild: { top: '31%', box: 140, art: 110 },
  won: { top: '46%', box: 240, art: 136 },
};
/** Room between the lights and the edge of the panel */
const GAP = 18;
const GAP_TOP = 16;

/** How long a light stays on after the player presses it */
export const PRESS_MS = 220;
/** How long the light pressed by mistake stays red */
export const MISTAKE_MS = 420;
/** So the "so close" sound does not step on the one of the mistake */
const NEAR_DELAY_S = 0.4;

/** Capture minigame: the wild Pokémon flashes a pattern of lights, to be repeated in order */
@Component({
  selector: 'app-memory-lights',
  templateUrl: './memory-lights.html',
  // Global, as the floating words are added by hand
  styleUrl: '../minigame-fx.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    PokemonArtworkComponent,
    TypeLabelComponent,
    RoundEndComponent,
    HeartsComponent,
    GameFrameComponent,
    PgIconComponent,
    ArcadePillsComponent,
  ],
  host: {
    class: 'block min-w-0',
    '(document:keydown)': 'pressByKey($event)',
  },
})
export class MemoryLightsComponent {
  protected readonly captureStore = inject(CaptureStore);
  private readonly sound = inject(SoundService);
  private readonly feedback = inject(FeedbackService);
  private readonly languages = inject(LanguageService);

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly flash = viewChild<ElementRef<HTMLElement>>('flash');
  private readonly hearts = viewChild('hearts', { read: ElementRef });
  private readonly mon = viewChild<ElementRef<HTMLElement>>('mon');
  private readonly rays = viewChild<ElementRef<HTMLElement>>('rays');
  protected readonly monElement = computed(() => this.mon()?.nativeElement ?? null);
  protected readonly raysElement = computed(() => this.rays()?.nativeElement ?? null);
  /** What wraps each light, in the order they are drawn */
  private readonly wraps = viewChildren<ElementRef<HTMLElement>>('wrap');
  private readonly marks = viewChildren<ElementRef<HTMLElement>>('mark');

  protected readonly encounter = inject(WildEncounter);

  protected readonly phone = inject(PHONE_SCREEN)();
  private readonly design = this.phone ? PHONE : WIDE;
  protected readonly geometry = this.design.geometry;
  protected readonly layouts = { wild: this.design.wild, won: this.design.won };
  /** Each light with its place in the panel */
  protected readonly lights = LIGHTS.map((light, index) => {
    const { width, height, light: size } = this.design.geometry;
    const lefts = [GAP, (width - size) / 2, width - GAP - size];
    const tops = [GAP_TOP, (height - size) / 2, height - GAP_TOP - size];
    return { ...light, index, left: lefts[light.column], top: tops[light.row] };
  });

  protected readonly phase = signal<Phase>('ready');
  protected readonly lit = signal<number | null>(null);
  private readonly pattern = signal<number[]>([]);
  /** Lights of the pattern already repeated */
  private readonly repeated = signal(0);
  protected readonly attempts = signal(MEMORY_ATTEMPTS);
  protected readonly failed = signal(false);
  /** Lights that were left, when the last mistake was close to the end */
  protected readonly near = signal<number | null>(null);
  /** The light just pressed by mistake */
  protected readonly mistake = signal<number | null>(null);
  protected readonly maxAttempts = MEMORY_ATTEMPTS;

  protected readonly rarity = computed(() => {
    const detail = this.encounter.detail();
    return detail ? rarityOf(detail.id, detail.captureRate) : null;
  });
  private readonly level = computed(() => {
    const rarity = this.rarity();
    return rarity ? MEMORY_LEVELS[rarity] : null;
  });
  /** One mark for each light of the pattern, filled as the player repeats it */
  protected readonly progress = computed(() =>
    Array.from({ length: this.level()?.length ?? 0 }, (_, index) => index < this.repeated()),
  );

  protected readonly rarityKey = rarityKey;
  protected readonly progressLabel = computed(
    () => `${this.repeated()} / ${this.progress().length}`,
  );
  protected readonly canShow = computed(
    () => !this.encounter.caught() && this.phase() === 'ready' && !this.encounter.searching(),
  );

  private readonly clock = inject(PageClock);
  private timers: (() => void)[] = [];

  constructor() {
    inject(DestroyRef).onDestroy(this.sound.holdMusic('lights'));
    this.encounter.arrived.pipe(takeUntilDestroyed()).subscribe(() => this.meet());
    inject(DestroyRef).onDestroy(() => this.clearTimers());
  }

  private meet(): void {
    this.clearTimers();
    this.lit.set(null);
    this.repeated.set(0);
    this.attempts.set(MEMORY_ATTEMPTS);
    this.failed.set(false);
    this.near.set(null);
    this.mistake.set(null);
    this.phase.set('ready');
  }

  /** Flashes a new pattern, then hands the lights to the player */
  protected show(): void {
    const level = this.level();
    if (!level || this.phase() !== 'ready' || this.encounter.searching()) {
      return;
    }
    this.clearTimers();
    this.pattern.set(randomPattern(level.length));
    this.repeated.set(0);
    this.failed.set(false);
    this.near.set(null);
    this.mistake.set(null);
    this.lit.set(null);
    this.phase.set('showing');

    let at = 0;
    patternTiming(level).forEach(({ gapMs, litMs }, step) => {
      const index = this.pattern()[step];
      at += gapMs;
      this.later(at, () => this.light(index));
      at += litMs;
      this.later(at, () => this.lit.set(null));
    });
    this.later(at, () => this.phase.set('repeating'));
  }

  protected press(index: number): void {
    const pokemon = this.encounter.wild();
    if (!pokemon || this.phase() !== 'repeating' || this.encounter.searching()) {
      return;
    }
    this.clearTimers();

    if (this.pattern()[this.repeated()] !== index) {
      this.miss(index);
      return;
    }

    this.light(index);
    this.later(PRESS_MS, () => this.lit.set(null));
    this.repeated.update((count) => count + 1);
    this.cheer(index);
    if (this.repeated() === this.pattern().length) {
      this.phase.set('landed');
      void this.encounter.capture(pokemon.id);
    }
  }

  /** A pattern got wrong: it starts over, or the Pokémon runs away */
  private miss(index: number): void {
    const near = nearMiss(this.pattern().length, this.repeated());
    this.lit.set(null);
    this.repeated.set(0);
    this.attempts.update((left) => left - 1);
    const fled = this.attempts() === 0;
    this.failed.set(!fled);
    this.near.set(near);
    this.phase.set(fled ? 'fled' : 'ready');

    this.mistake.set(index);
    this.later(MISTAKE_MS, () => this.mistake.set(null));
    const panel = this.panel()?.nativeElement;
    const flash = this.flash()?.nativeElement;
    const hearts = this.hearts()?.nativeElement;
    if (panel) {
      this.feedback.shake(panel, 9, 5);
    }
    if (flash) {
      this.feedback.flash(flash, '#d6362f', 0.32);
    }
    if (hearts) {
      this.feedback.pop(hearts);
    }
    this.feedback.vibrate([60, 40, 60]);
    if (fled) {
      this.encounter.escape();
    } else {
      this.sound.play('wrong');
    }
    if (near !== null) {
      this.sound.play('casi', 0, NEAR_DELAY_S);
      const wrap = this.wrapOf(index);
      if (wrap) {
        this.feedback.float(wrap, this.languages.translate('memory.almost'), 'red');
      }
    }
  }

  /** A light repeated: sparks of its colour, and the count from the second one */
  private cheer(index: number): void {
    const count = this.repeated();
    const wrap = this.wrapOf(index);
    if (wrap) {
      this.feedback.sparks(wrap, [LIGHTS[index].color, '#ffffff'], 18 + 3 * count);
      this.feedback.pop(wrap, 1.22);
      if (count > 1) {
        const last = count === this.pattern().length;
        this.feedback.float(wrap, `×${count}`, last ? 'gold' : 'normal');
      }
    }
    const mark = this.marks()[count - 1]?.nativeElement;
    if (mark) {
      this.feedback.pop(mark, 1.6);
    }
  }

  private wrapOf(index: number): HTMLElement | undefined {
    return this.wraps().find(({ nativeElement }) => nativeElement.dataset['wrap'] === `${index}`)
      ?.nativeElement;
  }

  /** Keys 1 to 5 press the lights, in the order they are numbered */
  protected pressByKey(event: KeyboardEvent): void {
    const index = ['1', '2', '3', '4', '5'].indexOf(event.key);
    const typing =
      event.target instanceof Element && !!event.target.closest('input, select, textarea, dialog');
    if (index < 0 || typing || event.repeat || event.ctrlKey || event.altKey || event.metaKey) {
      return;
    }
    this.press(index);
  }

  private light(index: number): void {
    this.lit.set(index);
    this.sound.play(LIGHTS[index].sound);
  }

  private later(milliseconds: number, run: () => void): void {
    this.timers.push(this.clock.after(milliseconds, run));
  }

  private clearTimers(): void {
    this.timers.forEach((cancel) => cancel());
    this.timers = [];
  }
}
