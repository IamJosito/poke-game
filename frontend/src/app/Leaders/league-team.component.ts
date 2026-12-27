import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslationKey } from '../i18n/translations';
import { HARD_LEVEL } from '../models/gym.model';
import { difficultyQuery, pageDifficulty, withDifficulty } from '../services/gym-difficulty';
import { LanguageService } from '../services/language.service';
import { EmptyStateComponent } from '../shared/EmptyState/empty-state';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TeamPickerComponent } from '../shared/TeamPicker/team-picker';
import { ToastService } from '../shared/Toast/toast.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { AuthStore } from '../store/auth.store';
import { CaptureStore } from '../store/capture.store';
import { GymStore, LEAGUE_ID } from '../store/gym.store';
import { LeagueFactsComponent } from './league-card';

/**
 * Who fights the Elite Four and the Champion, at /leaders/league/team: chosen once, for the five
 * battles. Whoever has not opened them goes back to the list, and whoever is already in, to the league.
 */
@Component({
  selector: 'app-league-team',
  templateUrl: './league-team.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EmptyStateComponent,
    LeagueFactsComponent,
    PgIconComponent,
    ScreenComponent,
    TeamPickerComponent,
    TranslatePipe,
  ],
})
export class LeagueTeamComponent {
  protected readonly authStore = inject(AuthStore);
  protected readonly store = inject(GymStore);
  protected readonly phone = inject(PHONE_SCREEN);
  private readonly captures = inject(CaptureStore);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);

  private readonly difficulty = pageDifficulty();
  protected readonly query = computed(() => difficultyQuery(this.difficulty()));
  /** The level nobody goes over, in hard */
  protected readonly cap = computed(() => (this.difficulty() === 'hard' ? HARD_LEVEL : null));
  protected readonly last = computed(() => this.store.team(this.difficulty()));
  protected readonly entering = signal(false);
  protected readonly league = computed(() => {
    const league = this.store.league(this.difficulty());
    return league?.open && !league.run ? league : null;
  });

  protected readonly rule = computed(
    () =>
      `league.teamRule${this.cap() ? 'Hard' : ''}${this.phone() ? 'Phone' : ''}` satisfies TranslationKey,
  );

  constructor() {
    this.store.see(LEAGUE_ID, this.difficulty());
    effect(() => {
      if (this.authStore.isLoggedIn()) {
        untracked(() => void this.store.load());
      }
    });
    effect(() => {
      const league = this.store.league(this.difficulty());
      if (league && !this.league()) {
        const page = withDifficulty(league.run ? '/leaders/league' : '/leaders', this.difficulty());
        untracked(() => void this.router.navigateByUrl(page, { replaceUrl: true }));
      }
    });
  }

  /** Once it is entered, the league is where to be */
  protected async enter(copyIds: number[]): Promise<void> {
    if (this.entering()) {
      return;
    }
    this.entering.set(true);
    const difficulty = this.difficulty();
    this.store.keepTeam(copyIds, difficulty);
    const refused = await this.store.enterLeague(copyIds, difficulty);
    this.entering.set(false);
    if (refused === null) {
      return;
    }
    if (['LEAGUE_CLOSED', 'HARD_CLOSED', 'LEAGUE_RUNNING'].includes(refused)) {
      void this.store.load();
      return;
    }
    if (refused) {
      // Those that cannot go say why once they are here again
      this.captures.reloadCopies();
    }
    this.toasts.error(this.language.translate(refused ? 'league.teamChanged' : 'league.failed'));
  }
}
