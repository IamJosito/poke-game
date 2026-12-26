import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../store/auth.store';
import { ReputationStore } from '../../store/reputation.store';
import { TrainerStore } from '../../store/trainer.store';
import { trainerSpriteUrl } from '../../transformer/trainer.transformer';
import { PageLeaveService } from '../can-leave.guard';
import { currentUrl } from '../Navigation/current-url';
import { ADMIN_ITEM, HOME_ITEM, isCurrent, NAV_GROUPS, NavItem } from '../Navigation/nav-items';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/**
 * Menu of the trainer at the left of wide screens: the pages in four groups, the admin panel for
 * who can enter it, and who is playing with the way to log in or out.
 */
@Component({
  selector: 'app-sidebar',
  templateUrl: './sidebar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe, NgOptimizedImage, RouterLink],
  host: { class: 'h-full min-h-0' },
})
export class SidebarComponent {
  protected readonly authStore = inject(AuthStore);
  private readonly trainerStore = inject(TrainerStore);
  private readonly reputation = inject(ReputationStore);
  private readonly pageLeave = inject(PageLeaveService);

  private readonly url = currentUrl();
  protected readonly home = HOME_ITEM;
  protected readonly adminItem = ADMIN_ITEM;
  protected readonly spriteUrl = computed(() => trainerSpriteUrl(this.trainerStore.spriteId()));
  protected readonly level = computed(() => this.reputation.reputation()?.level ?? null);
  /** The admin panel is for an ADMIN, and a TESTER has its saved batches */
  protected readonly canAdmin = computed(
    () => this.authStore.isAdmin() || this.authStore.isTester(),
  );
  /** The groups, with the admin panel at the end of the system one */
  protected readonly groups = computed(() =>
    NAV_GROUPS.map((group) => ({
      ...group,
      items: group.id === 'system' && this.canAdmin() ? [...group.items, ADMIN_ITEM] : group.items,
    })),
  );

  protected isCurrent(item: NavItem): boolean {
    return isCurrent(this.url(), item);
  }

  protected logIn(): void {
    this.authStore.openLogin();
  }

  protected logOut(): void {
    this.pageLeave.leave(() => void this.authStore.logout());
  }
}
