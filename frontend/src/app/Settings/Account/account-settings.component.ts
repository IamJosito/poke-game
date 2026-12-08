import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { findCardStyle } from '../../Trainer/catalog/catalog';
import { TrainerStore } from '../../store/trainer.store';
import { ChangeEmailComponent } from './change-email.component';
import { ChangePasswordComponent } from './change-password.component';

/** Changing the password or the email of the account, on the trainer card of the login dialog */
@Component({
  selector: 'app-account-settings',
  template: `
    @let colors = cardStyle().colors;
    <article
      class="trainer-card auth-card flex flex-col gap-4 rounded-3xl border-8 border-black p-4 text-white shadow-2xl sm:p-5"
      [style.--card-background]="colors.background"
      [style.--card-accent]="colors.accent"
      [style.--card-row]="colors.row"
      [style.--card-ink]="colors.ink"
      [attr.data-style]="cardStyle().id"
      aria-labelledby="account-heading"
      data-testid="account-settings"
    >
      <h2 id="account-heading" class="text-xl font-bold uppercase text-[var(--card-accent)]">
        {{ 'account.heading' | translate }}
      </h2>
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
    </article>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ChangePasswordComponent, ChangeEmailComponent],
})
export class AccountSettingsComponent {
  private readonly trainerStore = inject(TrainerStore);
  protected readonly cardStyle = computed(() => findCardStyle(this.trainerStore.cardStyleId()));
}
