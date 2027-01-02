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
import { ReputationTier } from '../../../models/reputation.model';
import { LanguageService } from '../../../services/language.service';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { formatMultiplier } from './format-multiplier';

/** The table of the multipliers of the reputation by streak, with the one of now marked */
@Component({
  selector: 'app-tiers-dialog',
  templateUrl: './tiers-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe],
})
export class TiersDialogComponent {
  private readonly language = inject(LanguageService);

  readonly tiers = input.required<readonly ReputationTier[]>();
  /** The streak the trainer has now */
  readonly streak = input.required<number>();
  /** How far the captures and the Arcade go, in tenths */
  readonly max = input.required<number>();
  readonly closed = output<void>();

  protected readonly rows = computed(() => {
    const tiers = this.tiers();
    const language = this.language.language();
    return tiers.map(({ from, multiplier }, index) => {
      const next = tiers[index + 1]?.from;
      return {
        from,
        to: next === undefined ? null : next - 1,
        multiplier: formatMultiplier(multiplier, language),
        now: this.streak() >= from && (next === undefined || this.streak() < next),
      };
    });
  });
  protected readonly limit = computed(() => formatMultiplier(this.max(), this.language.language()));

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }
}
