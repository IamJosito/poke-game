import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/**
 * The icon of a set inside a ring, filled with gold by the share of its uses that is left. There
 * is no number to see: it is only read out.
 */
@Component({
  selector: 'app-uses-ring',
  templateUrl: './uses-ring.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'flex shrink-0' },
})
export class UsesRingComponent {
  readonly icon = input.required<string>();
  readonly left = input.required<number>();
  readonly total = input.required<number>();

  /** From 0 to 100 */
  protected readonly share = computed(() => Math.round((this.left() * 100) / this.total()));
}
