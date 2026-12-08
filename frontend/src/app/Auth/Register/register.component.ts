import { ChangeDetectionStrategy, Component, inject, OnDestroy } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Password } from 'primeng/password';
import { AuthStore } from '../../store/auth.store';
import {
  MAX_EMAIL_LENGTH,
  maxPasswordBytes,
  passwordRules,
  passwordsMatch,
  USERNAME_PATTERN,
} from '../auth-validators';
import { CodeStepComponent } from '../CodeStep/code-step.component';
import { PasswordRulesComponent } from '../PasswordRules/password-rules.component';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';

/**
 * Sign up in two steps: the details, which email a code, and the code, which creates the account.
 * The details stay filled in, so going back to fix the email loses nothing.
 */
@Component({
  selector: 'app-register',
  templateUrl: './register.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ReactiveFormsModule,
    Button,
    InputText,
    Message,
    Password,
    CodeStepComponent,
    PasswordRulesComponent,
  ],
})
export class RegisterComponent implements OnDestroy {
  protected readonly authStore = inject(AuthStore);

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

  protected readonly password = toSignal(this.form.controls.password.valueChanges, {
    initialValue: '',
  });

  protected showError(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  protected get showMismatch(): boolean {
    return this.form.hasError('passwordsMismatch') && this.form.controls.confirmPassword.touched;
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { username, email, password } = this.form.getRawValue();
    void this.authStore.register({ username, email: email.trim(), password });
  }

  ngOnDestroy(): void {
    this.authStore.clearError();
  }
}
