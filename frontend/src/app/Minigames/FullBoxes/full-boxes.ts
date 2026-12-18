import { DecimalPipe, NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { PokeBallComponent } from '../../shared/PokeBall/poke-ball';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { FullBoxes } from '../../store/capture.store';
import { PokemonStore } from '../../store/pokemon.store';
import { spriteUrl } from '../../transformer/pokemon.transformer';

/**
 * A Pokémon was caught with every Box full: it was paid but not kept. It says so, with what the
 * capture paid, and leads to the Box to make room.
 */
@Component({
  selector: 'app-full-boxes',
  templateUrl: './full-boxes.html',
  styleUrl: '../../Box/PokemonData/data-row.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, DecimalPipe, NgOptimizedImage, PokeBallComponent],
})
export class FullBoxesComponent {
  private readonly pokemonStore = inject(PokemonStore);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly capture = input.required<FullBoxes>();
  /** How many Boxes there are, all of them full */
  readonly boxes = input.required<number>();
  readonly closed = output<void>();
  readonly boxRequested = output<void>();

  protected readonly sprite = computed(() => spriteUrl(this.capture().pokemonId));
  protected readonly name = computed(
    () =>
      this.pokemonStore.pokemons().find(({ id }) => id === this.capture().pokemonId)?.displayName ??
      '',
  );

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }
}
