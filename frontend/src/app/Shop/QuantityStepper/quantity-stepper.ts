import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  output,
} from '@angular/core';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';

/** How long − or + has to be held before it repeats, and how fast it goes, in milliseconds */
export const HOLD_DELAY = 400;
export const FIRST_REPEAT = 200;
export const FASTEST_REPEAT = 30;
/** Each repeat comes this much sooner than the one before */
const SPEED_UP = 0.85;

/**
 * − and + around a number that can also be typed, e.g. 25. Holding − or + keeps counting on its
 * own, faster and faster, until it is let go or reaches the end.
 */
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

  private timer: ReturnType<typeof setTimeout> | null = null;
  /** The units counted while a button is held, ahead of the value the parent gives back */
  private held = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.release());
  }

  /**
   * A click from the keyboard or a screen reader: exactly one unit. The one that ends a press of
   * the pointer (`detail` 1 or more) was already counted on the press.
   */
  protected click(event: MouseEvent, by: number): void {
    if (event.detail === 0) {
      this.step(this.value(), by);
    }
  }

  /** One unit at once and, while it is held, more and more often */
  protected press(event: PointerEvent, by: number): void {
    if (event.button !== 0) {
      return;
    }
    this.release();
    this.held = this.value();
    if (this.repeat(by)) {
      this.schedule(by, HOLD_DELAY, FIRST_REPEAT);
    }
  }

  /** Let go, out of the button, or taken by the browser: it stops */
  protected release(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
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

  private schedule(by: number, wait: number, next: number): void {
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.repeat(by)) {
        this.schedule(by, next, Math.max(FASTEST_REPEAT, next * SPEED_UP));
      }
    }, wait);
  }

  /** Counts one more unit of the hold; `false` once there is no further to go */
  private repeat(by: number): boolean {
    const units = this.step(this.held, by);
    if (units === null) {
      return false;
    }
    this.held = units;
    return units !== this.clamp(units + by);
  }

  private step(from: number, by: number): number | null {
    const units = this.clamp(from + by);
    if (units === from) {
      return null;
    }
    this.changed.emit(units);
    return units;
  }

  private clamp(units: number): number {
    return Math.min(this.max(), Math.max(this.min(), units));
  }
}
