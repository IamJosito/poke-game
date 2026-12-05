import { ChangeDetectionStrategy, Component, inject, OnDestroy } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Password } from 'primeng/password';
import { ScreenComponent } from '../../shared/Screen/screen.component';
import { AuthStore } from '../../store/auth.store';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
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
export class LoginComponent implements OnDestroy {
  protected readonly authStore = inject(AuthStore);

  protected readonly form = inject(NonNullableFormBuilder).group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    void this.authStore.login(this.form.getRawValue());
  }

  ngOnDestroy(): void {
    this.authStore.clearError();
  }
}
