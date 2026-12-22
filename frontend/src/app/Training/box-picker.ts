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
import { PokemonCopy } from '../models/capture.model';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { CaptureStore } from '../store/capture.store';
import { PokemonStore } from '../store/pokemon.store';
import { menuIconUrl } from '../transformer/pokemon.transformer';

type Place = { index: number; copy: PokemonCopy | null; name: string };

/** Modal to pick one Pokémon of the Boxes, box by box */
@Component({
  selector: 'app-box-picker',
  templateUrl: './box-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe, NgOptimizedImage],
})
export class BoxPickerComponent {
  private readonly captureStore = inject(CaptureStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly picked = output<PokemonCopy>();
  readonly closed = output<void>();

  protected readonly menuIconUrl = menuIconUrl;
  private readonly requestedBox = signal(1);
  protected readonly boxCount = this.captureStore.boxes;
  protected readonly box = computed(() => Math.min(this.requestedBox(), this.boxCount()));

  protected readonly places = computed((): Place[] => {
    const names = new Map(this.pokemonStore.pokemons().map((pokemon) => [pokemon.id, pokemon]));
    const bySlot = new Map(
      this.captureStore
        .copies()
        .filter((copy) => copy.box === this.box())
        .map((copy) => [copy.slot, copy]),
    );
    return Array.from({ length: this.captureStore.boxSize() }, (_, index) => {
      const copy = bySlot.get(index) ?? null;
      const pokemon = copy && names.get(copy.pokemonId);
      return { index, copy, name: copy?.nickname ?? pokemon?.displayName ?? '' };
    });
  });

  constructor() {
    this.captureStore.loadCopies();
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** The first box follows the last one and the other way round */
  protected goTo(box: number): void {
    const count = this.boxCount();
    this.requestedBox.set(((((box - 1) % count) + count) % count) + 1);
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }
}
