import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { PokemonCopy } from '../../models/capture.model';
import { Pokemon } from '../../models/pokemon.model';
import { BoldTextComponent } from '../../shared/BoldText/bold-text';
import { LeavingItemsComponent } from '../../shared/HeldItems/leaving-items';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';

const SQUARES = 9;
const MIN_MATCHES = 2;
const MAX_MATCHES = 4;

function randomBelow(limit: number): number {
  return Math.floor(Math.random() * limit);
}

/** A board hiding a few copies of the target among other Pokémon */
function buildBoard(target: Pokemon, pool: Pokemon[]): Pokemon[] {
  const others = pool.filter((pokemon) => pokemon.id !== target.id);
  const matches = MIN_MATCHES + randomBelow(MAX_MATCHES - MIN_MATCHES + 1);
  const board = Array.from({ length: SQUARES }, (_, index) =>
    index < matches || !others.length ? target : others[randomBelow(others.length)],
  );

  // Fisher-Yates shuffle
  for (let index = board.length - 1; index > 0; index--) {
    const swap = randomBelow(index + 1);
    [board[index], board[swap]] = [board[swap], board[index]];
  }
  return board;
}

/** Captcha minigame that confirms a release: pick every square with the Pokémon */
@Component({
  selector: 'app-release-captcha',
  templateUrl: './release-captcha.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BoldTextComponent,
    LeavingItemsComponent,
    TranslatePipe,
    NgOptimizedImage,
    PgIconComponent,
  ],
})
export class ReleaseCaptchaComponent {
  readonly pokemon = input.required<Pokemon>();
  /** The copy that goes, to warn about the item it holds */
  readonly copy = input<PokemonCopy | null>(null);
  /** Pokémon used to fill the rest of the board */
  readonly pool = input.required<Pokemon[]>();
  readonly solved = output<void>();
  readonly cancelled = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly board = linkedSignal(() => buildBoard(this.pokemon(), this.pool()));
  protected readonly picked = signal<ReadonlySet<number>>(new Set());
  protected readonly failed = signal(false);

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected toggle(square: number): void {
    this.picked.update((picked) => {
      const next = new Set(picked);
      if (!next.delete(square)) {
        next.add(square);
      }
      return next;
    });
    this.failed.set(false);
  }

  /** A wrong answer deals a new board */
  protected verify(): void {
    const target = this.pokemon().id;
    const correct = this.board().every(
      (pokemon, square) => (pokemon.id === target) === this.picked().has(square),
    );
    if (correct) {
      this.solved.emit();
      return;
    }

    this.board.set(buildBoard(this.pokemon(), this.pool()));
    this.picked.set(new Set());
    this.failed.set(true);
  }

  protected cancel(event?: Event): void {
    // Escape: the parent removes the dialog
    event?.preventDefault();
    this.cancelled.emit();
  }
}
