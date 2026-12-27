import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RARITY_COLORS, rarityKey } from '../../../Minigames/rarity';
import { Earnings } from '../../../models/wallet.model';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { MONEY_BONUS_PERCENT } from '../berries';
import { AmountPipe } from '../../AmountPipe/amount.pipe';

/**
 * What a capture paid, line by line as on a receipt: the capture by its rarity, then each bonus
 * on top of it, then the total. The money is already in the wallet; this only tells where it came
 * from.
 */
@Component({
  selector: 'app-earnings-receipt',
  templateUrl: './earnings-receipt.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, AmountPipe, PgIconComponent],
  host: { class: 'block' },
})
export class EarningsReceiptComponent {
  /** What the capture paid; one out of the Arcade carries the rarity it was paid for */
  readonly earnings = input.required<Earnings>();
  readonly closed = output<void>();

  protected readonly rarity = computed(() => {
    const rarity = this.earnings().rarity;
    return rarity ? { key: rarityKey(rarity), color: RARITY_COLORS[rarity] } : null;
  });
  /** What the capture itself paid, before the bonuses */
  protected readonly capture = computed(
    () =>
      this.earnings().pokedollars -
      this.earnings().firstCaptureBonus -
      (this.earnings().berryBonus ?? 0) -
      (this.earnings().effectBonus ?? 0),
  );
  protected readonly berryPercent = MONEY_BONUS_PERCENT;
}
