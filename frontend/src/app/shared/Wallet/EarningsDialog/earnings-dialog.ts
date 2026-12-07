import { DecimalPipe } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  output,
  viewChild,
} from '@angular/core';
import { Rarity, RARITY_COLORS, rarityKey } from '../../../Minigames/rarity';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { BERRY_DURATION_MS, MONEY_BONUS_PERCENT } from '../berries';
import { REWARDS } from '../rewards';

const RARITIES: readonly Rarity[] = ['common', 'uncommon', 'rare', 'legendary'];

/**
 * Modal opened from the wallet that tells how money is earned and how much each thing pays. The
 * amounts come from the same settings the server pays with.
 */
@Component({
  selector: 'app-earnings-dialog',
  templateUrl: './earnings-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, DecimalPipe],
})
export class EarningsDialogComponent {
  readonly closed = output<void>();

  protected readonly rewards = REWARDS;
  protected readonly berryPercent = MONEY_BONUS_PERCENT;
  protected readonly berryMinutes = BERRY_DURATION_MS / 60_000;
  protected readonly captures = RARITIES.map((rarity) => ({
    rarity,
    key: rarityKey(rarity),
    color: RARITY_COLORS[rarity],
    amount: REWARDS.storyCapture[rarity],
  }));

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** Whether the press that may become a click started outside the dialog */
  private pressedOutside = false;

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
