import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminUser } from '../../models/admin.model';
import { AdminService } from '../../services/admin.service';
import { LanguageService } from '../../services/language.service';
import { CardComponent } from '../../shared/Card/card.component';
import { ToastService } from '../../shared/Toast/toast.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { AdminStore, ConfirmationCancelledError } from '../../store/admin.store';
import { AuthStore } from '../../store/auth.store';

/** Wait after the last key before searching, so typing a name sends one request */
export const SEARCH_DELAY_MS = 300;

/** The accounts: their role, whether they test new features, and managing them */
@Component({
  selector: 'app-admin-users',
  templateUrl: './admin-users.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CardComponent, TranslatePipe, RouterLink],
})
export class AdminUsersComponent {
  private readonly adminStore = inject(AdminStore);
  private readonly service = inject(AdminService);
  private readonly toasts = inject(ToastService);
  private readonly language = inject(LanguageService);
  private readonly authStore = inject(AuthStore);
  private readonly ownId = computed(() => this.authStore.user()?.id ?? null);

  protected readonly users = signal<readonly AdminUser[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  /** Accounts whose role is being changed */
  protected readonly changing = signal<ReadonlySet<number>>(new Set());
  protected readonly hasMore = computed(() => this.users().length < this.total());

  private query = '';
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Only the answer to the last search is shown */
  private request = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    void this.load(false);
  }

  protected isOwn(user: AdminUser): boolean {
    return user.id === this.ownId();
  }

  protected search(event: Event): void {
    this.query = (event.target as HTMLInputElement).value.trim();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.load(false), SEARCH_DELAY_MS);
  }

  protected loadMore(): void {
    void this.load(true);
  }

  /** After a failed page, the list starts over */
  protected retry(): void {
    void this.load(false);
  }

  protected async changeTester(user: AdminUser, event: Event): Promise<void> {
    const checkbox = event.target as HTMLInputElement;
    const role = checkbox.checked ? 'TESTER' : 'USER';
    this.changing.update((ids) => new Set(ids).add(user.id));
    try {
      await this.adminStore.run(() => this.service.changeRole(user.id, role));
      this.users.update((users) => users.map((u) => (u.id === user.id ? { ...u, role } : u)));
      this.toasts.success(
        this.language.translate('adminUsers.roleChanged', { name: user.username, role }),
      );
    } catch (error) {
      checkbox.checked = !checkbox.checked;
      if (!(error instanceof ConfirmationCancelledError)) {
        this.toasts.error(this.language.translate(roleErrorKey(error), { name: user.username }));
      }
    } finally {
      this.changing.update((ids) => {
        const left = new Set(ids);
        left.delete(user.id);
        return left;
      });
    }
  }

  private async load(more: boolean): Promise<void> {
    const request = ++this.request;
    const offset = more ? this.users().length : 0;
    this.loading.set(true);
    this.failed.set(false);
    try {
      const page = await this.adminStore.run(() => this.service.users(this.query, offset));
      if (request !== this.request) {
        return;
      }
      this.users.update((users) => (more ? [...users, ...page.users] : page.users));
      this.total.set(page.total);
    } catch (error) {
      if (request === this.request && !(error instanceof ConfirmationCancelledError)) {
        this.failed.set(true);
      }
    } finally {
      if (request === this.request) {
        this.loading.set(false);
      }
    }
  }
}

function roleErrorKey(error: unknown) {
  if (error instanceof HttpErrorResponse && error.status === 409) {
    return 'adminUsers.targetIsAdmin' as const;
  }
  if (error instanceof HttpErrorResponse && error.status === 404) {
    return 'adminUsers.notFound' as const;
  }
  return 'adminUsers.roleFailed' as const;
}
