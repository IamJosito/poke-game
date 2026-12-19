import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { AdminStore } from '../store/admin.store';
import { AuthStore } from '../store/auth.store';
import { ConfirmPasswordComponent } from './ConfirmPassword/confirm-password';

/**
 * The admin panel: its sections, behind the password typed again. A TESTER only has the saved
 * batches, and no password to type
 */
@Component({
  selector: 'app-admin',
  template: `
    <app-screen [heading]="'admin.heading' | translate" backLink="/">
      <div
        class="mx-auto flex w-full max-w-4xl flex-col gap-4 p-3 has-[app-admin-history]:h-full has-[app-admin-prices]:h-full has-[app-give-pokemon]:max-w-6xl has-[app-give-pokemon]:!p-2 sm:p-4"
      >
        <router-outlet />
      </div>
    </app-screen>
    @if (adminStore.asking()) {
      <app-confirm-password />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ScreenComponent, TranslatePipe, RouterOutlet, ConfirmPasswordComponent],
})
export class AdminComponent {
  protected readonly adminStore = inject(AdminStore);

  constructor() {
    const authStore = inject(AuthStore);
    const router = inject(Router);
    if (authStore.isAdmin()) {
      void this.adminStore.start();
    }

    // Logged out, or a plain USER once the user is refreshed: out of the panel
    effect(() => {
      if (!authStore.isAdmin() && !authStore.isTester()) {
        untracked(() => void router.navigateByUrl('/'));
      }
    });
  }
}
