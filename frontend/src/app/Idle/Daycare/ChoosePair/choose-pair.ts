import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { BreedingData, offspringSpecies } from '../../../catalog/breeding';
import { PokemonCopy } from '../../../models/capture.model';
import { LanguageService } from '../../../services/language.service';
import { PgIconComponent } from '../../../shared/PgIcon/pg-icon';
import { SpriteListDirective, SpritePlaceDirective } from '../../../shared/SpriteList/sprite-list';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../../../sound/sound.service';
import { CaptureStore } from '../../../store/capture.store';
import { PokemonStore } from '../../../store/pokemon.store';
import { shinySpriteUrl, spriteUrl } from '../../../transformer/pokemon.transformer';
import { BREEDING_LOADER } from '../breeding-loader';
import { PairRefusal, REFUSAL_KEYS, refusalOf } from '../daycare-rules';

type Choice = { copy: PokemonCopy; name: string; refusal: PairRefusal | null };

/**
 * Every Pokémon of the account, to choose the two of a couple. With the first one chosen, those it
 * can breed with stay on and the rest say why not.
 */
@Component({
  selector: 'app-choose-pair',
  templateUrl: './choose-pair.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    NgOptimizedImage,
    PgIconComponent,
    SpriteListDirective,
    SpritePlaceDirective,
  ],
})
export class ChoosePairComponent {
  protected readonly captureStore = inject(CaptureStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly language = inject(LanguageService);
  private readonly sound = inject(SoundService);
  private readonly loadBreeding = inject(BREEDING_LOADER);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly chosen = output<[number, number]>();
  readonly closed = output<void>();

  protected readonly refusalKeys = REFUSAL_KEYS;
  protected readonly data = signal<BreedingData | null>(null);
  protected readonly dataFailed = signal(false);
  private readonly firstId = signal<number | null>(null);
  private readonly secondId = signal<number | null>(null);

  private readonly names = computed(
    () => new Map(this.pokemonStore.pokemons().map(({ id, displayName }) => [id, displayName])),
  );

  private byId(id: number | null): PokemonCopy | null {
    return this.captureStore.copies().find((copy) => copy.id === id) ?? null;
  }

  protected readonly first = computed(() => this.byId(this.firstId()));
  /** Only while it still fits the first one */
  protected readonly second = computed(() => {
    const data = this.data();
    const first = this.first();
    const second = this.byId(this.secondId());
    return data && first && second && !refusalOf(data, second, first) ? second : null;
  });

  /** Those that can be chosen first, then the rest, each in the order of the team and the Boxes */
  protected readonly choices = computed((): Choice[] => {
    const data = this.data();
    if (!data) {
      return [];
    }
    const first = this.first();
    const choices = this.captureStore
      .copies()
      .filter((copy) => copy.id !== first?.id)
      .map((copy) => ({ copy, name: this.nameOf(copy), refusal: refusalOf(data, copy, first) }));
    return [
      ...choices.filter(({ refusal }) => !refusal),
      ...choices.filter(({ refusal }) => refusal),
    ];
  });

  /** What will hatch from the two, by name: one species, or either of two */
  protected readonly offspring = computed((): string[] => {
    const data = this.data();
    const first = this.first();
    const second = this.second();
    return data && first && second
      ? offspringSpecies(data, first, second).map((id) => this.speciesName(id))
      : [];
  });

  constructor() {
    this.captureStore.loadCopies();
    // Who works may have changed since the Box was last asked for
    this.captureStore.reloadCopies();
    void this.loadData();
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected async loadData(): Promise<void> {
    this.dataFailed.set(false);
    try {
      this.data.set(await this.loadBreeding());
    } catch {
      this.dataFailed.set(true);
    }
  }

  protected speciesName(pokemonId: number): string {
    return this.names().get(pokemonId) ?? `#${pokemonId}`;
  }

  protected nameOf(copy: PokemonCopy): string {
    return copy.nickname ?? this.speciesName(copy.pokemonId);
  }

  protected sprite(copy: PokemonCopy): string {
    return copy.shiny ? shinySpriteUrl(copy.pokemonId) : spriteUrl(copy.pokemonId);
  }

  protected pick(copy: PokemonCopy): void {
    if (!this.first()) {
      this.sound.play('select');
      this.firstId.set(copy.id);
    } else if (this.second()?.id === copy.id) {
      this.sound.play('cursor');
      this.secondId.set(null);
    } else {
      this.sound.play('select');
      this.secondId.set(copy.id);
    }
  }

  protected dropFirst(): void {
    this.sound.play('cursor');
    this.firstId.set(null);
    this.secondId.set(null);
  }

  protected dropSecond(): void {
    this.sound.play('cursor');
    this.secondId.set(null);
  }

  protected confirm(): void {
    this.chosen.emit([this.first()!.id, this.second()!.id]);
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.sound.play('close');
    this.closed.emit();
  }

  protected offspringParams(): { first: string; second: string } {
    const [first, second = ''] = this.offspring();
    return { first, second };
  }

  protected errorText(): string {
    const key = this.captureStore.copiesError();
    return this.language.translate(key ?? 'daycare.loadFailed');
  }
}
