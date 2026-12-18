import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Reputation, REPUTATION_POINTS } from '../../../models/reputation.model';
import { Rarity, RARITY_COLORS, rarityKey } from '../../../Minigames/rarity';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { ReputationBarComponent } from '../reputation-bar';

const RARITIES: readonly Rarity[] = ['common', 'uncommon', 'rare', 'legendary'];

/**
 * Modal opened from the reputation in the title bar: the level, how far the next one is, and how
 * points are earned. A locked reputation says so.
 */
@Component({
  selector: 'app-reputation-dialog',
  templateUrl: './reputation-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ReputationBarComponent],
})
export class ReputationDialogComponent {
  readonly reputation = input.required<Reputation>();
  readonly closed = output<void>();

  protected readonly captures = RARITIES.map((rarity) => ({
    rarity,
    key: rarityKey(rarity),
    color: RARITY_COLORS[rarity],
    points: REPUTATION_POINTS[rarity],
  }));

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  /** Whether the press that may become a click started outside the dialog */
  private pressedOutside = false;

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected press(event: MouseEvent): void {
    this.pressedOutside = this.isOutside(event);
  }

  /** A click on the backdrop closes; a drag that merely ends there does not */
  protected clickOutside(event: MouseEvent): void {
    if (this.pressedOutside && this.isOutside(event)) {
      this.close();
    }
  }

  protected close(event?: Event): void {
    // Escape: the parent removes the dialog
    event?.preventDefault();
    this.closed.emit();
  }

  /** The backdrop reports the dialog as its target, so only the position tells them apart */
  private isOutside({ target, clientX, clientY }: MouseEvent): boolean {
    const dialog = this.dialog().nativeElement;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return (
      target === dialog && (clientX < left || clientX > right || clientY < top || clientY > bottom)
    );
  }
}
