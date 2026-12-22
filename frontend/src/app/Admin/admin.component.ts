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
    <app-screen
      [heading]="(isAdmin() ? 'admin.heading' : 'adminSets.title') | translate"
      backLink="/"
    >
      @if (!isAdmin()) {
        <span screenTitle class="pg-tag pg-vi">TESTER</span>
      }
      <div class="pg-text flex h-full min-h-0 flex-col gap-[14px] px-3 pt-3 md:px-6 md:pt-[14px]">
        @if (isAdmin()) {
          <nav
            class="pg-chips shrink-0"
            [attr.aria-label]="'admin.heading' | translate"
            data-admin-sections
          >
            @for (section of sections; track section.path) {
              <a
                class="pg-chip"
                [routerLink]="section.path"
                routerLinkActive="sticky inset-x-0 z-10"
                ariaCurrentWhenActive="page"
              >
                {{ section.label | translate }}
              </a>
            }
          </nav>
        }
        <div class="min-h-0 flex-1 overflow-y-auto p-[3px] pb-4">
          <router-outlet />
        </div>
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
  /** A TESTER only has the saved batches, so there are no sections to choose */
  protected readonly isAdmin = computed(() => this.authStore.isAdmin());
  protected readonly sections = SECTIONS;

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
