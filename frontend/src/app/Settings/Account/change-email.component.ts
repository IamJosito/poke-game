import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Password } from 'primeng/password';
import { MAX_EMAIL_LENGTH } from '../../Auth/auth-validators';
import { CodeFlow } from '../../Auth/code-flow';
import { CodeStepComponent } from '../../Auth/CodeStep/code-step.component';
import { AccountService } from '../../services/account.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';

export type EmailStep = 'start' | 'current-code' | 'new-email' | 'new-code' | 'done';

/**
 * Changing the email in three steps: the password and the current email, which get a code; then
 * the new email, which gets another. It is only saved once that second code is right.
 */
@Component({
  selector: 'app-change-email',
  templateUrl: './change-email.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ReactiveFormsModule,
    Button,
    InputText,
    Message,
    Password,
    CodeStepComponent,
  ],
})
export class ChangeEmailComponent {
  protected readonly flow = new CodeFlow();
  protected readonly step = signal<EmailStep>('start');

  private readonly account = inject(AccountService);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly startForm = this.formBuilder.group({
    password: ['', Validators.required],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(MAX_EMAIL_LENGTH)]],
  });

  protected readonly newForm = this.formBuilder.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(MAX_EMAIL_LENGTH)]],
  });

  protected showError(form: 'start' | 'new', name: 'password' | 'email'): boolean {
    const control = form === 'new' ? this.newForm.controls.email : this.startForm.controls[name];
    return control.invalid && control.touched;
  }

  protected async start(): Promise<void> {
    if (this.startForm.invalid) {
      this.startForm.markAllAsTouched();
      return;
    }
    const { password, email } = this.startForm.getRawValue();
    const trimmed = email.trim();
    const pending = await this.flow.run(
      this.account.startEmailChange(password, trimmed, this.flow.lang()),
    );
    if (pending) {
      this.flow.codeSent(trimmed, pending);
      this.startForm.controls.password.reset();
      this.step.set('current-code');
    }
  }

  protected async verify(code: string): Promise<void> {
    const request = { operationToken: this.flow.token()!, code };
    if (this.step() === 'current-code') {
      if (await this.flow.ok(this.account.verifyCurrentEmail(request))) {
        this.flow.resent.set(false);
        this.step.set('new-email');
      }
    } else if (await this.flow.ok(this.account.verifyNewEmail(request))) {
      this.flow.reset();
      this.startForm.reset();
      this.newForm.reset();
      this.step.set('done');
    }
  }

  protected resend(): Promise<void> {
    return this.flow.resend((request) => this.account.resendEmailCode(request));
  }

  protected async sendNewEmail(): Promise<void> {
    if (this.newForm.invalid) {
      this.newForm.markAllAsTouched();
      return;
    }
    const email = this.newForm.getRawValue().email.trim();
    const pending = await this.flow.run(
      this.account.sendNewEmail(this.flow.token()!, email, this.flow.lang()),
    );
    if (pending) {
      this.flow.codeSent(email, pending);
      this.step.set('new-code');
    }
  }

  /** Back to the new email, to fix a typo: the current one is already proven */
  protected editNewEmail(): void {
    this.flow.error.set(null);
    this.flow.resent.set(false);
    this.step.set('new-email');
  }

  protected restart(): void {
    this.flow.reset();
    this.step.set('start');
  }
}
