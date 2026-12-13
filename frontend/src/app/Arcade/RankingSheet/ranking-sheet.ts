import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  output,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { ArcadeRankingComponent } from '../Ranking/arcade-ranking';

/** The ranking over the minigames, from the bottom of the screens with no room beside them */
@Component({
  selector: 'app-ranking-sheet',
  templateUrl: './ranking-sheet.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ArcadeRankingComponent],
})
export class RankingSheetComponent {
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** Escape: the parent removes the sheet */
  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }

  /** A press outside the sheet lands on the dialog itself */
  protected onClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) {
      this.close();
    }
  }
}
