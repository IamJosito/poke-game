import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { AdminStore } from '../store/admin.store';
import { AuthStore } from '../store/auth.store';
import { ConfirmPasswordComponent } from './ConfirmPassword/confirm-password';

const SECTIONS = [
  { path: '/admin/users', label: 'adminUsers.heading' },
  { path: '/admin/resources', label: 'admin.resources' },
  { path: '/admin/give-pokemon', label: 'admin.givePokemon' },
  { path: '/admin/sets', label: 'admin.sets' },
  { path: '/admin/prices', label: 'admin.prices' },
  { path: '/admin/history', label: 'admin.history' },
] as const;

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
        <!-- The sections, until the panel is redrawn with its own tabs -->
        <nav class="pg-chips" [attr.aria-label]="'admin.heading' | translate" data-admin-sections>
          @for (section of sections(); track section.path) {
            <a
              class="pg-chip"
              [routerLink]="section.path"
              routerLinkActive
              ariaCurrentWhenActive="page"
            >
              {{ section.label | translate }}
            </a>
          }
        </nav>
        <router-outlet />
      </div>
    </app-screen>
    @if (adminStore.asking()) {
      <app-confirm-password />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ScreenComponent,
    TranslatePipe,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    ConfirmPasswordComponent,
  ],
})
export class AdminComponent {
  protected readonly adminStore = inject(AdminStore);
  private readonly authStore = inject(AuthStore);
  /** A TESTER only has the saved batches */
  protected readonly sections = computed(() =>
    this.authStore.isAdmin() ? SECTIONS : SECTIONS.filter(({ path }) => path === '/admin/sets'),
  );

  constructor() {
    const authStore = this.authStore;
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
