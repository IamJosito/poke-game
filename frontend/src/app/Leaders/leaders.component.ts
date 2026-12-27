import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslationKey } from '../i18n/translations';
import { GymLeader, GymTier } from '../models/gym.model';
import { LanguageService } from '../services/language.service';
import { EmptyStateComponent } from '../shared/EmptyState/empty-state';
import { GymDifficultyComponent } from '../shared/GymDifficulty/gym-difficulty';
import { LeaderAvatarComponent } from '../shared/LeaderSprite/leader-avatar';
import { MedalComponent } from '../shared/Medal/medal';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { AuthStore } from '../store/auth.store';
import { GymStore, LEAGUE_ID } from '../store/gym.store';
import { findGymLeader } from '../Trainer/catalog/rivals';
import { AllMedalsComponent } from './all-medals';
import { LeagueCardComponent } from './league-card';
import { LeaderCardComponent } from './leader-card';

/** What the tag of a medal says, and its colour */
const STATES = {
  won: { id: 'won', label: 'gyms.won', look: 'pg-gr' },
  open: { id: 'open', label: 'gyms.open', look: 'pg-gold' },
  locked: { id: 'locked', label: 'gyms.locked', look: 'pg-dk' },
} as const;

/** Where the list starts: whoever is next, in the last medal that can be fought for */
function nextOne(tiers: GymTier[]): GymLeader | undefined {
  const leaders = tiers.filter(({ open }) => open).at(-1)?.leaders ?? [];
  return leaders.find(({ beaten }) => !beaten) ?? leaders[0];
}

/**
 * The gym leaders, at /leaders: the eight medals, from the weakest below to the best above, and the
 * card of the chosen leader, with the way to choose the team or what is needed first.
 */
@Component({
  selector: 'app-leaders',
  templateUrl: './leaders.component.html',
  styleUrl: './leaders.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AllMedalsComponent,
    EmptyStateComponent,
    GymDifficultyComponent,
    LeaderAvatarComponent,
    LeaderCardComponent,
    LeagueCardComponent,
    MedalComponent,
    PgIconComponent,
    RouterLink,
    ScreenComponent,
    TranslatePipe,
  ],
})
export class LeadersComponent {
  protected readonly authStore = inject(AuthStore);
  protected readonly store = inject(GymStore);
  protected readonly phone = inject(PHONE_SCREEN);
  private readonly language = inject(LanguageService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The leader pressed or fought the last; until then, the next one to beat */
  protected readonly chosen = computed(() => {
    const seen = this.store.seen();
    const id = (seen === LEAGUE_ID ? null : seen) ?? nextOne(this.store.tiers())?.id;
    return id ? this.store.find(id) : null;
  });
  /** The Elite Four and the Champion, once they are open: with the 8 medals, what comes next */
  protected readonly league = computed(() => {
    const league = this.store.league();
    return league?.open ? league : null;
  });
  protected readonly leagueChosen = computed(
    () => !!this.league() && (this.store.seen() ?? LEAGUE_ID) === LEAGUE_ID,
  );
  protected readonly leagueText = computed((): TranslationKey =>
    this.league()?.run
      ? 'league.savedText'
      : this.league()?.beaten
        ? 'league.repeatText'
        : 'league.laterText',
  );
  protected readonly text = computed((): { key: TranslationKey; number: number } => {
    const { tier, leader } = this.chosen()!;
    if (!tier.open) {
      return { key: 'gyms.before', number: tier.medal - 1 };
    }
    return {
      key: leader.beaten ? 'gyms.repeatText' : tier.won ? 'gyms.firstPrize' : 'gyms.firstWin',
      number: tier.medal,
    };
  });

  protected readonly tiers = computed(() => {
    const language = this.language.language();
    return this.store.tiers().map((tier) => ({
      ...tier,
      state: STATES[tier.won ? 'won' : tier.open ? 'open' : 'locked'],
      leaders: tier.leaders.flatMap((leader) => {
        const face = findGymLeader(leader.id);
        return face
          ? {
              ...leader,
              face,
              name: face.name[language],
              /** What a screen reader says, as the avatar and the tick only show it */
              label: (!tier.open
                ? 'gyms.labelLocked'
                : leader.beaten
                  ? 'gyms.labelBeaten'
                  : 'gyms.label') as TranslationKey,
              typeName: this.language.translate(`types.${leader.type}`),
            }
          : [];
      }),
    }));
  });

  protected chooseLeague(): void {
    this.store.see(LEAGUE_ID);
  }

  /** What the medals open has been told: the list goes on to it */
  protected medalsTold(): void {
    this.store.medalsTold();
    this.chooseLeague();
  }

  constructor() {
    effect(() => {
      if (this.authStore.isLoggedIn()) {
        untracked(() => void this.store.load());
      }
    });
    // The list starts at its end; whoever is chosen may be further up
    let shown = false;
    afterRenderEffect(() => {
      if (!shown && this.chosen()) {
        shown = true;
        this.host.nativeElement
          .querySelector('[data-leader][aria-pressed=true], [data-league][aria-pressed=true]')
          ?.closest('section, [data-league]')
          // Missing in the test DOM
          ?.scrollIntoView?.({ block: 'nearest' });
      }
    });
  }
}
