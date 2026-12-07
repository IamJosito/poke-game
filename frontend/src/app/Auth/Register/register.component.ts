import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnDestroy,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputOtp } from 'primeng/inputotp';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Password } from 'primeng/password';
import { AuthStore } from '../../store/auth.store';
import {
  CODE_PATTERN,
  MAX_EMAIL_LENGTH,
  maxPasswordBytes,
  MIN_PASSWORD_LENGTH,
  PASSWORD_RULES,
  passwordRules,
  passwordsMatch,
  USERNAME_PATTERN,
} from '../auth-validators';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';

export const CODE_LENGTH = 6;

/**
 * Sign up in two steps: the details, which email a code, and the code, which creates the account.
 * The details stay filled in, so going back to fix the email loses nothing.
 */
@Component({
  selector: 'app-register',
  templateUrl: './register.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ReactiveFormsModule, Button, InputOtp, InputText, Message, Password],
})
export class RegisterComponent implements OnDestroy {
  protected readonly authStore = inject(AuthStore);
  protected readonly minPasswordLength = MIN_PASSWORD_LENGTH;
  protected readonly codeLength = CODE_LENGTH;

  private readonly formBuilder = inject(NonNullableFormBuilder);

  protected readonly form = this.formBuilder.group(
    {
      username: ['', [Validators.required, Validators.pattern(USERNAME_PATTERN)]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(MAX_EMAIL_LENGTH)]],
      password: ['', [Validators.required, passwordRules, maxPasswordBytes]],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );

  protected readonly codeForm = this.formBuilder.group({
    code: ['', [Validators.required, Validators.pattern(CODE_PATTERN)]],
  });

  private readonly password = toSignal(this.form.controls.password.valueChanges, {
    initialValue: '',
  });

  /** Each requirement of the password and whether what is typed meets it */
  protected readonly rules = computed(() =>
    PASSWORD_RULES.map((rule) => ({ ...rule, met: rule.test(this.password()) })),
  );

  /** Ticks every second for the countdown to ask for another code */
  private readonly now = signal(Date.now());

  protected readonly secondsToResend = computed(() => {
    const verification = this.authStore.verification();
    return verification ? Math.max(0, Math.ceil((verification.resendAt - this.now()) / 1000)) : 0;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    // Only in the browser: the server never shows the dialog
    afterNextRender(() => {
      const timer = setInterval(() => this.now.set(Date.now()), 1000);
      destroyRef.onDestroy(() => clearInterval(timer));
    });
  }

  protected showError(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  protected get showMismatch(): boolean {
    return this.form.hasError('passwordsMismatch') && this.form.controls.confirmPassword.touched;
  }

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { username, email, password } = this.form.getRawValue();
    if (await this.authStore.register({ username, email: email.trim(), password })) {
      this.codeStarted();
    }
  }

  protected verify(): void {
    if (this.codeForm.invalid) {
      this.codeForm.markAllAsTouched();
      return;
    }
    void this.authStore.verifyCode(this.codeForm.getRawValue().code);
  }

  protected async resend(): Promise<void> {
    await this.authStore.resendCode();
    this.codeStarted();
  }

  /** A new code: the boxes empty and the countdown starts from now */
  private codeStarted(): void {
    this.codeForm.reset();
    this.now.set(Date.now());
  }

  ngOnDestroy(): void {
    this.authStore.clearError();
  }
}
