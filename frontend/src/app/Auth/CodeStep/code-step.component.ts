import { faEnvelope } from '@fortawesome/free-solid-svg-icons/faEnvelope';
import { IconComponent } from '../../shared/Icon/icon';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { InputOtp } from 'primeng/inputotp';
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
  imports: [IconComponent, TranslatePipe, ReactiveFormsModule, InputOtp],
})
export class CodeStepComponent {
  protected readonly icons = { mail: faEnvelope };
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
      const timer = setInterval(() => this.now.set(Date.now()), 1000);
      destroyRef.onDestroy(() => clearInterval(timer));
    });
    // A new code: the boxes empty and the countdown starts from now
    effect(() => {
      this.resendAt();
      this.form.reset();
      this.now.set(Date.now());
    });
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.verify.emit(this.form.getRawValue().code);
  }
}
