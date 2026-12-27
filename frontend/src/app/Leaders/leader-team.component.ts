import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { LanguageService } from '../services/language.service';
import { EmptyStateComponent } from '../shared/EmptyState/empty-state';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TeamPickerComponent } from '../shared/TeamPicker/team-picker';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { AuthStore } from '../store/auth.store';
import { GymStore } from '../store/gym.store';
import { findGymLeader } from '../Trainer/catalog/rivals';
import { LeaderFactsComponent } from './leader-facts';

const LEADERS_PAGE = '/leaders';

/**
 * Who fights a gym leader, at /leaders/:leader/team. One whose medal is still locked, or that does
 * not exist, leads back to the list, which says what is needed first.
 */
@Component({
  selector: 'app-leader-team',
  templateUrl: './leader-team.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EmptyStateComponent,
    LeaderFactsComponent,
    PgIconComponent,
    ScreenComponent,
    TeamPickerComponent,
    TranslatePipe,
  ],
})
export class LeaderTeamComponent {
  protected readonly authStore = inject(AuthStore);
  protected readonly store = inject(GymStore);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);

  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('leader') ?? '';
  protected readonly last = this.store.team();

  protected readonly rival = computed(() => {
    const found = this.store.find(this.id);
    return found?.tier.open ? found.leader : null;
  });
  protected readonly name = computed(
    () => findGymLeader(this.id)?.name[this.language.language()] ?? '',
  );

  constructor() {
    if (findGymLeader(this.id)) {
      this.store.see(this.id);
    }
    effect(() => {
      if (this.authStore.isLoggedIn()) {
        untracked(() => void this.store.load());
      }
    });
    effect(() => {
      if (this.store.tiers().length && !this.rival()) {
        untracked(() => void this.router.navigateByUrl(LEADERS_PAGE, { replaceUrl: true }));
      }
    });
  }

  protected fight(copyIds: number[]): void {
    this.store.keepTeam(copyIds);
    void this.router.navigate(['/battle'], { queryParams: { mode: 'gym', leader: this.id } });
  }
}
