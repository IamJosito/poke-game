import { DatePipe, DecimalPipe, NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { REDUCED_MOTION } from '../Minigames/CircleCatch/capture-animator';
import { PokemonCopy } from '../models/capture.model';
import { Pokemon } from '../models/pokemon.model';
import { PokemonDetailComponent } from '../Pokedex/PokemonDetail/pokemon-detail';
import { ReleaseCaptchaComponent } from '../Pokedex/ReleaseCaptcha/release-captcha';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../sound/sound.service';
import { CaptureStore } from '../store/capture.store';
import { PokemonStore } from '../store/pokemon.store';

/** A slot of the box on screen: empty when the copy is null */
type Slot = { index: number; copy: PokemonCopy | null; pokemon: Pokemon | null };

/** Columns of a box: 30 slots make 5 rows of 6 */
const COLUMNS = 6;

/** The Pokémon of the trainer, copy by copy, in boxes of 30 slots */
@Component({
  selector: 'app-box',
  templateUrl: './box.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    DatePipe,
    DecimalPipe,
    NgOptimizedImage,
    RouterLink,
    Button,
    ScreenComponent,
    PokemonDetailComponent,
    ReleaseCaptchaComponent,
  ],
})
export class BoxComponent {
  protected readonly pokemonStore = inject(PokemonStore);
  protected readonly captureStore = inject(CaptureStore);
  private readonly sound = inject(SoundService);
  private readonly reducedMotion = inject(REDUCED_MOTION);

  protected readonly columns = COLUMNS;

  /** The box on screen, starting at 1 */
  private readonly requestedBox = signal(1);

  /** The system setting is only known in the browser, so the server renders with motion */
  protected readonly still = signal(false);

  /** Copy whose details are open over the box */
  protected readonly detailed = signal<PokemonCopy | null>(null);

  /** Copy waiting for the captcha to be solved before it is released */
  protected readonly releaseCandidate = signal<PokemonCopy | null>(null);

  private readonly pokemonById = computed(
    () => new Map(this.pokemonStore.pokemons().map((pokemon) => [pokemon.id, pokemon])),
  );

  /** Boxes appear on their own as the previous one fills up, so there are as many as the last one used */
  protected readonly boxCount = computed(() =>
    Math.max(1, ...this.captureStore.copies().map((copy) => copy.box)),
  );

  /** Keeps the box on screen valid when copies are released and the last box disappears */
  protected readonly box = computed(() => Math.min(this.requestedBox(), this.boxCount()));

  protected readonly slots = computed((): Slot[] => {
    const byIndex = new Map(
      this.captureStore
        .copies()
        .filter((copy) => copy.box === this.box())
        .map((copy) => [copy.slot, copy]),
    );
    const pokemons = this.pokemonById();
    return Array.from({ length: this.captureStore.boxSize() }, (_, index) => {
      const copy = byIndex.get(index) ?? null;
      return { index, copy, pokemon: copy ? (pokemons.get(copy.pokemonId) ?? null) : null };
    });
  });

  protected readonly detailedPokemon = computed(() => {
    const copy = this.detailed();
    return copy ? (this.pokemonById().get(copy.pokemonId) ?? null) : null;
  });

  protected readonly candidatePokemon = computed(() => {
    const copy = this.releaseCandidate();
    return copy ? (this.pokemonById().get(copy.pokemonId) ?? null) : null;
  });

  /** Nothing to show until the copies have arrived at least once */
  protected readonly opening = computed(
    () => this.captureStore.copiesLoading() && !this.captureStore.copies().length,
  );

  protected readonly capturedIds = computed(
    () => new Set(this.captureStore.copies().map((copy) => copy.pokemonId)),
  );

  constructor() {
    this.captureStore.loadCopies();
    afterNextRender(() => this.still.set(this.reducedMotion()));
  }

  protected goTo(box: number): void {
    const target = Math.min(Math.max(box, 1), this.boxCount());
    if (target !== this.box()) {
      this.sound.play('cursor');
      this.requestedBox.set(target);
    }
  }

  protected isReleasing(copy: PokemonCopy): boolean {
    return this.captureStore.releasingCopyIds().includes(copy.id);
  }

  protected openDetail(copy: PokemonCopy): void {
    this.sound.play('open');
    this.detailed.set(copy);
  }

  protected closeDetail(): void {
    this.sound.play('close');
    this.detailed.set(null);
  }

  protected askToRelease(copy: PokemonCopy): void {
    this.detailed.set(null);
    this.releaseCandidate.set(copy);
  }

  protected cancelRelease(): void {
    this.releaseCandidate.set(null);
  }

  protected release(copy: PokemonCopy): void {
    this.releaseCandidate.set(null);
    this.sound.play('release');
    this.captureStore.releaseCopy(copy);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const targets: Record<string, number> = {
      ArrowLeft: this.box() - 1,
      ArrowRight: this.box() + 1,
    };
    const target = targets[event.key];
    if (target !== undefined) {
      event.preventDefault();
      this.goTo(target);
    }
  }
}
