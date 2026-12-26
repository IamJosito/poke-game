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
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { FullBoxes } from '../../store/capture.store';
import { PokemonStore } from '../../store/pokemon.store';
import { AmountPipe } from '../../shared/AmountPipe/amount.pipe';

/**
 * A Pokémon was caught with every Box full: it was paid but not kept. It says so, with what the
 * capture paid, and leads to the Box to make room.
 */
@Component({
  selector: 'app-full-boxes',
  templateUrl: './full-boxes.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, AmountPipe, PgIconComponent],
})
export class FullBoxesComponent {
  private readonly pokemonStore = inject(PokemonStore);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly capture = input.required<FullBoxes>();
  /** How many Boxes there are, all of them full */
  readonly boxes = input.required<number>();
  readonly closed = output<void>();
  readonly boxRequested = output<void>();

  /** A visitor is paid nothing */
  protected readonly paid = computed(() => this.capture().pokedollars > 0);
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
