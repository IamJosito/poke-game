import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';

/** − and + around a number that can also be typed, e.g. 25 */
@Component({
  selector: 'app-quantity-stepper',
  templateUrl: './quantity-stepper.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'inline-flex items-center gap-1' },
})
export class QuantityStepperComponent {
  readonly value = input.required<number>();
  readonly max = input.required<number>();
  /** What is counted, for screen readers */
  readonly name = input.required<string>();
  /** Below it the − button is off; 0 lets it go out of the cart */
  readonly min = input(0);
  readonly changed = output<number>();

  protected step(by: number): void {
    this.changed.emit(this.clamp(this.value() + by));
  }

  /** A typed number counts once it is left or confirmed; anything else goes back to the value */
  protected type(event: Event): void {
    const field = event.target as HTMLInputElement;
    const typed = Number.parseInt(field.value, 10);
    const units = Number.isNaN(typed) ? this.value() : this.clamp(typed);
    field.value = String(units);
    if (units !== this.value()) {
      this.changed.emit(units);
    }
  }

  private clamp(units: number): number {
    return Math.min(this.max(), Math.max(this.min(), units));
  }
}
