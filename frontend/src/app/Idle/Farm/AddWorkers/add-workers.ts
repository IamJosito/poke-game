import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { PokemonCopy } from '../../../models/capture.model';
import { Pokemon } from '../../../models/pokemon.model';
import { PgIconComponent } from '../../../shared/PgIcon/pg-icon';
import { RarityPillComponent } from '../../../shared/RarityPill/rarity-pill';
import { SpeciesNumberPipe } from '../../../shared/SpeciesNumberPipe/species-number.pipe';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { WorkBadgeComponent } from '../../../shared/WorkBadge/work-badge';
import { SoundService } from '../../../sound/sound.service';
import { CaptureStore } from '../../../store/capture.store';
import { PokemonStore } from '../../../store/pokemon.store';
import { menuIconUrl, shinySpriteUrl } from '../../../transformer/pokemon.transformer';
import { FarmStore } from '../../../store/farm.store';
import { faster, MINUTES_SAVED, speciesRarity } from '../farm-rules';

type Slot = { index: number; copy: PokemonCopy | null; pokemon: Pokemon | null };

/** The Box, to choose several Pokémon to send to the farm */
@Component({
  selector: 'app-add-workers',
  templateUrl: './add-workers.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PgIconComponent,
    TranslatePipe,
    SpeciesNumberPipe,
    NgOptimizedImage,
    RarityPillComponent,
    WorkBadgeComponent,
  ],
})
export class AddWorkersComponent {
  private readonly farm = inject(FarmStore);
  /** How many more Pokémon the farm takes */
  readonly free = input.required<number>();
  /** Copies already working, whatever the list of the Box says */
  readonly working = input<readonly number[]>([]);
  readonly added = output<number[]>();
  readonly closed = output<void>();

  protected readonly captureStore = inject(CaptureStore);
  protected readonly pokemonStore = inject(PokemonStore);
  private readonly sound = inject(SoundService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly menuIconUrl = menuIconUrl;
  protected readonly shinySpriteUrl = shinySpriteUrl;

  private readonly requestedBox = signal(1);
  private readonly chosen = signal<ReadonlySet<number>>(new Set());
  private readonly hovered = signal<PokemonCopy | null>(null);

  private readonly pokemonById = computed(
    () => new Map(this.pokemonStore.pokemons().map((pokemon) => [pokemon.id, pokemon])),
  );
  protected readonly boxCount = computed(() =>
    Math.max(1, ...this.captureStore.copies().map((copy) => copy.box ?? 1)),
  );
  protected readonly box = computed(() => Math.min(this.requestedBox(), this.boxCount()));
  // The team is not in the Boxes, and the farm does not take it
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

  /** The chosen copies that can still be sent */
  protected readonly selected = computed(() =>
    this.captureStore
      .copies()
      .filter((copy) => this.chosen().has(copy.id) && !this.isBusy(copy))
      .map((copy) => copy.id),
  );

  protected readonly preview = computed(() => {
    const copy = this.hovered();
    const pokemon = copy && this.pokemonById().get(copy.pokemonId);
    if (!copy || !pokemon) {
      return null;
    }
    const rarity = speciesRarity(pokemon.id);
    const minutes = faster(MINUTES_SAVED[rarity], this.farm.fasterPercent());
    return { copy, pokemon, rarity, minutes };
  });

  constructor() {
    this.captureStore.loadCopies();
    // Who works may have changed since the Box was last asked for
    this.captureStore.reloadCopies();
    this.sound.play('open');
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected isWorking(copy: PokemonCopy): boolean {
    return !!copy.working || this.working().includes(copy.id);
  }

  /** Working already, or reserved for a friend */
  protected isBusy(copy: PokemonCopy): boolean {
    return this.isWorking(copy) || !!copy.reserved;
  }

  protected isSelected(copy: PokemonCopy): boolean {
    return this.selected().includes(copy.id);
  }

  protected rarityKey(pokemonId: number) {
    return `rarity.${speciesRarity(pokemonId)}` as const;
  }

  protected hover(copy: PokemonCopy): void {
    this.hovered.set(copy);
  }

  protected toggle(copy: PokemonCopy): void {
    this.hovered.set(copy);
    const ids = new Set(this.selected());
    if (ids.delete(copy.id)) {
      this.sound.play('cursor');
    } else if (!this.isBusy(copy) && ids.size < this.free()) {
      this.sound.play('select');
      ids.add(copy.id);
    } else {
      this.sound.play('wrong');
      return;
    }
    this.chosen.set(ids);
  }

  /** The first box follows the last one and the other way round */
  protected goTo(box: number): void {
    const count = this.boxCount();
    this.sound.play('cursor');
    this.requestedBox.set(((((box - 1) % count) + count) % count) + 1);
  }

  protected confirm(): void {
    this.added.emit(this.selected());
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.sound.play('close');
    this.closed.emit();
  }
}
