import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LanguageService } from '../../services/language.service';
import { PageLeaveService } from '../../shared/can-leave.guard';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { ToastService } from '../../shared/Toast/toast.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { AuthStore } from '../../store/auth.store';
import { TrainerStore } from '../../store/trainer.store';
import { trainerSpriteUrl } from '../../transformer/trainer.transformer';
import { ChangeEmailComponent } from './change-email.component';
import { ChangePasswordComponent } from './change-password.component';

/** Who is logged in, with the way out, and changing the password or the email of the account */
@Component({
  selector: 'app-account-settings',
  template: `
    <div class="pg-card flex items-center gap-2.5">
      <span class="pg-ava" style="width: 50px; height: 50px">
        <!-- Zoomed in on the upper half of the sprite, where the face is -->
        <img
          [ngSrc]="spriteUrl()"
          alt=""
          width="80"
          height="80"
          class="h-[3.75rem] w-[3.75rem] max-w-none translate-y-2 object-contain [image-rendering:pixelated]"
        />
      </span>
      <div class="min-w-0 flex-1">
        <b class="block truncate text-[18px]" data-testid="account-user">{{
          authStore.user()?.username
        }}</b>
        <p class="pg-mut m-0 text-[13px]">{{ 'settings.savedProgress' | translate }}</p>
      </div>
      <button type="button" class="pg-btn pg-s pg-dan !min-h-11" (click)="logOut()" data-log-out>
        <app-pg-icon name="logOut" [size]="18" />
        {{ 'common.logOut' | translate }}
      </button>
    </div>

    <section class="pg-card flex flex-col gap-2.5" aria-labelledby="privacy-heading">
      <h2 id="privacy-heading" class="m-0 text-[20px] font-bold leading-[1.15]">
        {{ 'account.privacy' | translate }}
      </h2>
      <button
        type="button"
        role="switch"
        class="pg-sw w-full text-left"
        [attr.aria-checked]="showLastSeen()"
        aria-labelledby="last-seen-name"
        aria-describedby="last-seen-hint"
        (click)="flipLastSeen()"
        data-last-seen
      >
        <span class="min-w-0 flex-1">
          <span id="last-seen-name" class="block text-[16px] font-bold">{{
            'account.showLastSeen' | translate
          }}</span>
          <span id="last-seen-hint" class="pg-mut font-medium">{{
            'account.showLastSeenHint' | translate
          }}</span>
        </span>
        <i></i>
      </button>
    </section>

    <div class="grid items-start gap-[14px] md:grid-cols-2">
      <section class="pg-card flex flex-col gap-2.5" aria-labelledby="change-password-heading">
        <h2 id="change-password-heading" class="m-0 text-[20px] font-bold leading-[1.15]">
          {{ 'account.changePassword' | translate }}
        </h2>
        <app-change-password />
      </section>
      <section class="pg-card flex flex-col gap-2.5" aria-labelledby="change-email-heading">
        <h2 id="change-email-heading" class="m-0 text-[20px] font-bold leading-[1.15]">
          {{ 'account.changeEmail' | translate }}
        </h2>
        <app-change-email />
      </section>
    </div>
  `,
  host: { class: 'flex flex-col gap-[14px]', 'data-testid': 'account-settings' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgOptimizedImage,
    PgIconComponent,
    TranslatePipe,
    ChangePasswordComponent,
    ChangeEmailComponent,
  ],
})
export class AccountSettingsComponent {
  protected readonly authStore = inject(AuthStore);
  private readonly trainerStore = inject(TrainerStore);
  private readonly pageLeave = inject(PageLeaveService);
  private readonly toasts = inject(ToastService);
  private readonly language = inject(LanguageService);
  protected readonly spriteUrl = computed(() => trainerSpriteUrl(this.trainerStore.spriteId()));

  /** On until they turn it off; it is kept in the account */
  protected readonly showLastSeen = computed(() => this.authStore.user()?.showLastSeen !== false);

  protected async flipLastSeen(): Promise<void> {
    await this.trainerStore.change({ showLastSeen: !this.showLastSeen() });
    // Not in the card, which would grow
    const error = this.trainerStore.saveError();
    if (error) {
      this.toasts.error(this.language.translate(error));
      this.trainerStore.dismissError();
    }
  }

  protected logOut(): void {
    this.pageLeave.leave(() => void this.authStore.logout());
  }
}
