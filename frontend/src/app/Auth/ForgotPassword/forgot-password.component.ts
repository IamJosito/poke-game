import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Password } from 'primeng/password';
import { AccountService } from '../../services/account.service';
import { AuthDialogService } from '../../services/auth-dialog.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import {
  MAX_EMAIL_LENGTH,
  maxPasswordBytes,
  passwordRules,
  passwordsMatch,
} from '../auth-validators';
import { CodeFlow } from '../code-flow';
import { CodeStepComponent } from '../CodeStep/code-step.component';
import { PasswordRulesComponent } from '../PasswordRules/password-rules.component';

export type ForgotStep = 'email' | 'code' | 'password' | 'done';

/**
 * Recovering the password in the login dialog: the email, the code sent to it and the new
 * password. The API answers the same whether the email has an account or not, so the screen
 * cannot tell either.
 */
@Component({
  selector: 'app-forgot-password',
  templateUrl: './forgot-password.component.html',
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
export class ForgotPasswordComponent {
  protected readonly dialog = inject(AuthDialogService);
  protected readonly flow = new CodeFlow();
  protected readonly step = signal<ForgotStep>('email');

  private readonly account = inject(AccountService);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  protected readonly emailForm = this.formBuilder.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(MAX_EMAIL_LENGTH)]],
  });

  protected readonly passwordForm = this.formBuilder.group(
    {
      password: ['', [Validators.required, passwordRules, maxPasswordBytes]],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );

  protected readonly password = toSignal(this.passwordForm.controls.password.valueChanges, {
    initialValue: '',
  });

  protected async sendCode(): Promise<void> {
    if (this.emailForm.invalid) {
      this.emailForm.markAllAsTouched();
      return;
    }
    const email = this.emailForm.getRawValue().email.trim();
    const pending = await this.flow.run(this.account.forgotPassword(email, this.flow.lang()));
    if (pending) {
      this.flow.codeSent(email, pending);
      this.step.set('code');
    }
  }

  protected async verify(code: string): Promise<void> {
    const operationToken = this.flow.token()!;
    if (await this.flow.ok(this.account.verifyRecovery({ operationToken, code }))) {
      this.flow.resent.set(false);
      this.step.set('password');
    }
  }

  protected resend(): Promise<void> {
    return this.flow.resend((request) => this.account.resendRecovery(request));
  }

  protected async save(): Promise<void> {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    const { password } = this.passwordForm.getRawValue();
    if (await this.flow.ok(this.account.resetPassword(this.flow.token()!, password))) {
      this.flow.reset();
      this.step.set('done');
    }
  }

  /** Back to the email, still filled in */
  protected restart(): void {
    this.flow.reset();
    this.passwordForm.reset();
    this.step.set('email');
  }

  protected showError(form: 'email' | 'password' | 'confirmPassword'): boolean {
    const control =
      form === 'email' ? this.emailForm.controls.email : this.passwordForm.controls[form];
    return control.invalid && control.touched;
  }

  protected get showMismatch(): boolean {
    return (
      this.passwordForm.hasError('passwordsMismatch') &&
      this.passwordForm.controls.confirmPassword.touched
    );
  }
}
