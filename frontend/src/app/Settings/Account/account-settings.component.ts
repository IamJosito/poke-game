import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { SettingsCardComponent } from '../SettingsCard/settings-card.component';
import { ChangeEmailComponent } from './change-email.component';
import { ChangePasswordComponent } from './change-password.component';

/** Changing the password or the email of the account */
@Component({
  selector: 'app-account-settings',
  template: `
    <app-settings-card
      [heading]="'account.heading' | translate"
      headingId="account-heading"
      data-testid="account-settings"
    >
      <section class="flex flex-col gap-3" aria-labelledby="change-password-heading">
        <h3 id="change-password-heading" class="card-row font-bold">
          {{ 'account.changePassword' | translate }}
        </h3>
        <app-change-password />
      </section>
      <section class="flex flex-col gap-3" aria-labelledby="change-email-heading">
        <h3 id="change-email-heading" class="card-row font-bold">
          {{ 'account.changeEmail' | translate }}
        </h3>
        <app-change-email />
      </section>
    </app-settings-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, SettingsCardComponent, ChangePasswordComponent, ChangeEmailComponent],
})
export class AccountSettingsComponent {}
