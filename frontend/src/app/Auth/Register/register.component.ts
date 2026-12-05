import { ChangeDetectionStrategy, Component, inject, OnDestroy } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Password } from 'primeng/password';
import { ScreenComponent } from '../../shared/Screen/screen.component';
import { AuthStore } from '../../store/auth.store';
import {
  MAX_EMAIL_LENGTH,
  maxPasswordBytes,
  MIN_PASSWORD_LENGTH,
  passwordsMatch,
  USERNAME_PATTERN,
} from '../auth-validators';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';

@Component({
  selector: 'app-register',
  templateUrl: './register.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ReactiveFormsModule,
    RouterLink,
    Button,
    InputText,
    Message,
    Password,
    ScreenComponent,
  ],
})
export class RegisterComponent implements OnDestroy {
  protected readonly authStore = inject(AuthStore);
  protected readonly minPasswordLength = MIN_PASSWORD_LENGTH;

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      username: ['', [Validators.required, Validators.pattern(USERNAME_PATTERN)]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(MAX_EMAIL_LENGTH)]],
      password: [
        '',
        [Validators.required, Validators.minLength(MIN_PASSWORD_LENGTH), maxPasswordBytes],
      ],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );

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
