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
import type { Minigame } from '../../Minigames/wild-encounter';
import { GameSummary } from '../../models/arcade.model';
import { FeedbackService } from '../../shared/Feedback/feedback.service';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../../sound/sound.service';
import { arcadeGameName } from '../arcade-games';

/** How a game of the arcade went, as soon as its first Pokémon gets away */
@Component({
  selector: 'app-game-over-dialog',
  templateUrl: './game-over-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PgIconComponent],
})
export class GameOverDialogComponent {
  readonly summary = input.required<GameSummary>();
  readonly game = input.required<Minigame>();
  /** The Pokémon that got away */
  readonly pokemonName = input.required<string>();
  /** A visitor has no pay, record nor place, and is told how to get them */
  readonly loggedIn = input.required<boolean>();
  readonly rankingRequested = output<void>();
  readonly playAgain = output<void>();
  readonly closed = output<void>();

  protected readonly gameKey = computed(() => arcadeGameName(this.game()));

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly record = viewChild<ElementRef<HTMLElement>>('record');
  private readonly sound = inject(SoundService);
  private readonly feedback = inject(FeedbackService);

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => {
      this.dialog().nativeElement.showModal?.();
      const record = this.record()?.nativeElement;
      if (record) {
        this.sound.play('record');
        this.feedback.pop(record);
      }
    });
  }

  /** Escape: the parent removes the dialog */
  protected cancel(event: Event): void {
    event.preventDefault();
    this.closed.emit();
  }
}
