import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PokemonArtworkComponent } from '../../shared/PokemonArtwork/pokemon-artwork';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../../shared/TypeLabel/type-label';
import { SoundEffect } from '../../sound/sound-effects';
import { SoundService } from '../../sound/sound.service';
import { CaptureStore } from '../../store/capture.store';
import { CONFETTI } from '../CircleCatch/capture-animator';
import { CALM_MOTION } from '../../shared/reduced-motion';
import { rarityKey, rarityOf } from '../rarity';
import { WildEncounter } from '../wild-encounter';
import { MEMORY_ATTEMPTS, MEMORY_LEVELS, randomPattern } from './memory-rules';

/**
 * `ready`: waiting for the player to ask for the pattern. `landed`: the pattern was
 * repeated, and the Pokémon stays caught once the API saves it.
 */
type Phase = 'ready' | 'showing' | 'repeating' | 'landed' | 'fled';

type Light = { column: number; sound: SoundEffect; color: string };

/** Two on the left, one in the middle and two on the right, each with its colour and note */
const LIGHTS: readonly Light[] = [
  { column: 0, sound: 'light1', color: '#ff4d4d' },
  { column: 0, sound: 'light2', color: '#3d9bff' },
  { column: 1, sound: 'light3', color: '#ffd93d' },
  { column: 2, sound: 'light4', color: '#3ddc84' },
  { column: 2, sound: 'light5', color: '#c46bff' },
];

/** How long a light stays on after the player presses it */
export const PRESS_MS = 220;

/** Capture minigame: the wild Pokémon flashes a pattern of lights, to be repeated in order */
@Component({
  selector: 'app-memory-lights',
  templateUrl: './memory-lights.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PokemonArtworkComponent, TypeLabelComponent],
  host: {
    class: 'flex min-w-0 flex-col',
    '(document:keydown)': 'pressByKey($event)',
  },
})
export class MemoryLightsComponent {
  protected readonly captureStore = inject(CaptureStore);
  private readonly sound = inject(SoundService);
  private readonly confetti = inject(CONFETTI);
  private readonly calmMotion = inject(CALM_MOTION);

  protected readonly encounter = inject(WildEncounter);

  protected readonly columns = [0, 1, 2].map((column) =>
    LIGHTS.map((light, index) => ({ ...light, index })).filter((light) => light.column === column),
  );

  protected readonly phase = signal<Phase>('ready');
  protected readonly lit = signal<number | null>(null);
  private readonly pattern = signal<number[]>([]);
  /** Lights of the pattern already repeated */
  private readonly repeated = signal(0);
  protected readonly attempts = signal(MEMORY_ATTEMPTS);
  protected readonly failed = signal(false);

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

  private timers: ReturnType<typeof setTimeout>[] = [];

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
    this.lit.set(null);
    this.phase.set('showing');

    let at = 0;
    for (const index of this.pattern()) {
      at += level.gapMs;
      this.later(at, () => this.light(index));
      at += level.litMs;
      this.later(at, () => this.lit.set(null));
    }
    this.later(at, () => this.phase.set('repeating'));
  }

  protected press(index: number): void {
    const pokemon = this.encounter.wild();
    if (!pokemon || this.phase() !== 'repeating' || this.encounter.searching()) {
      return;
    }
    this.clearTimers();

    if (this.pattern()[this.repeated()] !== index) {
      this.lit.set(null);
      this.repeated.set(0);
      this.attempts.update((left) => left - 1);
      const fled = this.attempts() === 0;
      this.failed.set(!fled);
      this.phase.set(fled ? 'fled' : 'ready');
      this.sound.play(fled ? 'fled' : 'wrong');
      if (fled) {
        this.encounter.escape();
      }
      return;
    }

    this.light(index);
    this.later(PRESS_MS, () => this.lit.set(null));
    this.repeated.update((count) => count + 1);
    if (this.repeated() === this.pattern().length) {
      this.phase.set('landed');
      this.sound.play('caught');
      if (!this.calmMotion()) {
        this.confetti.fire({ particleCount: 90, spread: 75, origin: { y: 0.55 } });
      }
      void this.encounter.capture(pokemon.id);
    }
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
    this.timers.push(setTimeout(run, milliseconds));
  }

  private clearTimers(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }
}
