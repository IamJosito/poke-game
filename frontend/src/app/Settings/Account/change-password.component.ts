import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Password } from 'primeng/password';
import { maxPasswordBytes, passwordRules, passwordsMatch } from '../../Auth/auth-validators';
import { CodeFlow } from '../../Auth/code-flow';
import { PasswordRulesComponent } from '../../Auth/PasswordRules/password-rules.component';
import { AccountService } from '../../services/account.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';

/** A new password, given the current one. The other devices are logged out */
@Component({
  selector: 'app-change-password',
  templateUrl: './change-password.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ReactiveFormsModule, Button, Message, Password, PasswordRulesComponent],
})
export class ChangePasswordComponent {
  protected readonly flow = new CodeFlow();
  protected readonly changed = signal(false);

  private readonly account = inject(AccountService);

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      currentPassword: ['', Validators.required],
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

  protected async submit(): Promise<void> {
    this.changed.set(false);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { currentPassword, password } = this.form.getRawValue();
    if (await this.flow.ok(this.account.changePassword(currentPassword, password))) {
      this.form.reset();
      this.changed.set(true);
    }
  }
}
