import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { GymDifficulty, GymLeader, HARD_LEVEL } from '../models/gym.model';
import { difficultyQuery, pageDifficulty, withDifficulty } from '../services/gym-difficulty';
import { LanguageService } from '../services/language.service';
import { EmptyStateComponent } from '../shared/EmptyState/empty-state';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../shared/phone-screen';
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
  protected readonly phone = inject(PHONE_SCREEN);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);

  private readonly route = inject(ActivatedRoute).snapshot;
  /** The weekly challenge: its leader and their team are the ones of this week, and any level will do */
  protected readonly weekly = !!this.route.data['weekly'];
  private readonly difficulty = this.weekly ? signal<GymDifficulty>('normal') : pageDifficulty();
  private readonly id = computed(() =>
    this.weekly ? (this.store.weekly()?.leader ?? '') : (this.route.paramMap.get('leader') ?? ''),
  );
  protected readonly query = computed(() => difficultyQuery(this.difficulty()));
  /** The level nobody goes over, in hard */
  protected readonly cap = computed(() => (this.difficulty() === 'hard' ? HARD_LEVEL : null));
  protected readonly last = computed(() => this.store.team(this.difficulty()));

  protected readonly rival = computed((): GymLeader | null => {
    if (this.weekly) {
      const challenge = this.store.weekly();
      if (!challenge || challenge.won) {
        return null;
      }
      const { leader, type, region, minLevel, maxLevel, teamSize, reward } = challenge;
      return {
        id: leader,
        type,
        region,
        minLevel,
        maxLevel,
        requiredLevel: 1,
        teamSize,
        beaten: true,
        firstReward: reward,
        repeatReward: reward,
      };
    }
    const found = this.store.find(this.id(), this.difficulty());
    return found?.tier.open ? found.leader : null;
  });
  protected readonly name = computed(
    () => findGymLeader(this.id())?.name[this.language.language()] ?? '',
  );

  constructor() {
    if (!this.weekly && findGymLeader(this.id())) {
      this.store.see(this.id(), this.difficulty());
    }
    effect(() => {
      if (this.authStore.isLoggedIn()) {
        untracked(() => void this.store.load());
      }
    });
    effect(() => {
      if (this.store.gyms() && !this.rival()) {
        const list = withDifficulty(LEADERS_PAGE, this.difficulty());
        untracked(() => void this.router.navigateByUrl(list, { replaceUrl: true }));
      }
    });
  }

  protected fight(copyIds: number[]): void {
    this.store.keepTeam(copyIds, this.difficulty());
    void this.router.navigate(['/battle'], {
      queryParams: this.weekly
        ? { mode: 'weekly' }
        : { mode: 'gym', leader: this.id(), ...this.query() },
    });
  }
}
