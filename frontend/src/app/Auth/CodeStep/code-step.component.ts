import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChildren,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslationKey } from '../../i18n/translations';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { CODE_PATTERN } from '../auth-validators';

export const CODE_LENGTH = 6;

/**
 * Typing the code emailed to `email`: six boxes, a countdown to ask for another and the reminder
 * to look in spam. Registering, recovering the password and changing the email all use it.
 */
@Component({
  selector: 'app-code-step',
  templateUrl: './code-step.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ReactiveFormsModule],
})
export class CodeStepComponent {
  readonly email = input.required<string>();
  /** When another code can be asked for, in milliseconds since the epoch. A new value empties the boxes */
  readonly resendAt = input.required<number>();
  readonly pending = input(false);
  /** Whether the code on screen is a new one, to say so */
  readonly resent = input(false);
  readonly error = input<TranslationKey | null>(null);
  /** The link back to the previous step */
  readonly backLabel = input.required<TranslationKey>();

  readonly verify = output<string>();
  readonly resend = output<void>();
  readonly back = output<void>();

  protected readonly codeLength = CODE_LENGTH;
  protected readonly digits = signal<string[]>(Array(CODE_LENGTH).fill(''));
  private readonly boxes = viewChildren<ElementRef<HTMLInputElement>>('box');
  protected readonly form = inject(NonNullableFormBuilder).group({
    code: ['', [Validators.required, Validators.pattern(CODE_PATTERN)]],
  });

  /** Ticks every second for the countdown */
  private readonly now = signal(Date.now());

  protected readonly secondsToResend = computed(() =>
    Math.max(0, Math.ceil((this.resendAt() - this.now()) / 1000)),
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    // Only in the browser: the server never shows a code step
    afterNextRender(() => {
      this.focusBox(0);
      const timer = setInterval(() => this.now.set(Date.now()), 1000);
      destroyRef.onDestroy(() => clearInterval(timer));
    });
    // A new code: the boxes empty and the countdown starts from now
    effect(() => {
      this.resendAt();
      this.form.reset();
      this.digits.set(Array(CODE_LENGTH).fill(''));
      this.now.set(Date.now());
    });
  }

  /** One digit typed in a box, or a whole code written by the keyboard of the phone */
  protected onInput(index: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const typed = input.value.replace(/\D/g, '');
    if (typed === '') {
      this.fill(index, '');
      input.value = '';
      return;
    }
    this.fill(index, typed);
    input.value = this.digits()[index];
  }

  protected onKeydown(index: number, event: KeyboardEvent): void {
    if (event.key === 'Backspace' && this.digits()[index] === '' && index > 0) {
      this.fill(index - 1, '');
      this.focusBox(index - 1);
    } else if (event.key === 'ArrowLeft' && index > 0) {
      this.focusBox(index - 1);
    } else if (event.key === 'ArrowRight' && index < CODE_LENGTH - 1) {
      this.focusBox(index + 1);
    }
  }

  protected onPaste(index: number, event: ClipboardEvent): void {
    event.preventDefault();
    this.fill(index, event.clipboardData?.getData('text').replace(/\D/g, '') ?? '');
  }

  /** Writes the digits from a box on and moves to the next empty one */
  private fill(index: number, text: string): void {
    const digits = [...this.digits()];
    if (text === '') {
      digits[index] = '';
    } else {
      [...text].slice(0, CODE_LENGTH - index).forEach((digit, offset) => {
        digits[index + offset] = digit;
      });
    }
    this.digits.set(digits);
    this.form.controls.code.setValue(digits.join(''));
    this.form.controls.code.markAsDirty();
    if (text !== '') {
      this.focusBox(Math.min(index + text.length, CODE_LENGTH - 1));
    }
  }

  private focusBox(index: number): void {
    this.boxes()[index]?.nativeElement.focus();
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.verify.emit(this.form.getRawValue().code);
  }
}
