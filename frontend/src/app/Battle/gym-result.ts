import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  ViewEncapsulation,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslationKey } from '../i18n/translations';
import { difficultyQuery } from '../services/gym-difficulty';
import { LanguageService } from '../services/language.service';
import { BoldTextComponent } from '../shared/BoldText/bold-text';
import { HeldItemIconComponent } from '../shared/HeldItems/held-item-icon';
import { HeldItemNames } from '../shared/HeldItems/held-item-names';
import { LeaderAvatarComponent } from '../shared/LeaderSprite/leader-avatar';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { formatAmount } from '../shared/Reputation/format-amount';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { GymStore } from '../store/gym.store';
import { findGymLeader } from '../Trainer/catalog/rivals';
import { GymView, LeagueView, ResultView } from './battle-view';
import { faceOf, leaderText } from './trainer-presentation';
import { BoostTagComponent } from '../shared/Reputation/Tiers/boost-tag';

type Cell = { key: string; label: TranslationKey; number?: number; value: string };

/**
 * What came of the battle against a gym leader, in the block under the scene: the first win with its
 * big prize, any other one, or a defeat. And that of one of the league that was won, which goes on to
 * the next one or, after the Champion, to the trainer card
 */
@Component({
  selector: 'app-gym-result',
  templateUrl: './gym-result.html',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BoldTextComponent,
    HeldItemIconComponent,
    LeaderAvatarComponent,
    PgIconComponent,
    RouterLink,
    TranslatePipe,
    BoostTagComponent,
  ],
  host: { class: 'pg-out', role: 'status', 'data-bt': 'card', '[class.pg-tight]': 'tight()' },
})
export class GymResultComponent {
  private readonly language = inject(LanguageService);
  private readonly items = inject(HeldItemNames);
  private readonly gyms = inject(GymStore);
  private readonly medals = computed(() =>
    this.hard() ? this.gyms.hardMedals() : this.gyms.medals(),
  );

  readonly result = input.required<ResultView>();
  /** One of the two */
  readonly gym = input<GymView | null>(null);
  readonly league = input<LeagueView | null>(null);
  /** Of the hard league, where every way out goes back to */
  readonly hard = input(false);
  /** Where the team against that leader is chosen */
  readonly teamLink = input.required<string>();
  /** The buttons wait, dimmed, until everything has been told */
  readonly ready = input(false);
  readonly phone = input(false);
  /** Once more, with the same team */
  readonly again = output<void>();

  protected readonly query = computed(() => difficultyQuery(this.hard() ? 'hard' : 'normal'));
  protected readonly ending = computed((): 'first' | 'again' | 'lost' | 'next' | 'champion' => {
    const league = this.league();
    if (league) {
      return league.champion ? 'champion' : 'next';
    }
    const { win } = this.gym()!;
    return win ? (win.firstWin ? 'first' : 'again') : 'lost';
  });
  protected readonly face = computed(() => {
    const league = this.league();
    return league ? faceOf(league) : findGymLeader(this.gym()!.leader);
  });

  protected readonly title = computed(() => {
    const ending = this.ending();
    return this.language.translate(
      ending === 'again' ? 'battle.won' : ending === 'lost' ? 'battle.lost' : 'gyms.beaten',
      { name: this.name() },
    );
  });
  protected readonly text = computed(() => {
    const text = this.language.translate.bind(this.language);
    const league = this.league();
    if (league) {
      return league.champion
        ? text('league.enters')
        : text('league.beatenCount', { count: league.number });
    }
    const { leader, medal, win } = this.gym()!;
    if (!win) {
      return text(leaderText(leader, 'lostTo'), { name: this.name() });
    }
    if (this.gym()!.weekly) {
      return text('weekly.beaten');
    }
    if (!win.firstWin) {
      return text('gyms.beatenAgain', { name: this.name() });
    }
    if (win.medal === null) {
      return text('gyms.alreadyWon', { number: medal });
    }
    // The last one opens no other
    return win.opened === null
      ? text(this.hard() ? 'gyms.lastMedalHard' : 'gyms.lastMedal')
      : text(this.hard() ? 'gyms.openedHard' : 'gyms.opened', { number: win.opened });
  });

  protected readonly cells = computed((): Cell[] => {
    const { experience, reputation, money } = this.result();
    const gym = this.gym();
    if (gym && !gym.win) {
      const { beaten, all, medal } = gym;
      return [
        {
          key: 'rivals',
          label: 'gyms.rivalsBeaten',
          value: this.language.translate('gyms.rivalsCount', { count: beaten, all }),
        },
        // Lost against another leader of a medal that is won already
        ...(this.medals().includes(medal)
          ? []
          : [
              {
                key: 'medal',
                label: 'gyms.medal' as const,
                number: medal,
                value: this.language.translate('gyms.pending'),
              },
            ]),
      ];
    }
    const { item = null } = (this.league()?.end ?? gym?.win)?.reward ?? {};
    return [
      { key: 'experience', label: 'battle.experience', value: `+${this.amount(experience)}` },
      ...((this.league() ? reputation > 0 : gym?.win?.firstWin)
        ? [{ key: 'reputation', label: 'battle.reputation' as const, value: `+${reputation}` }]
        : []),
      { key: 'money', label: 'battle.money', value: `+₽${this.amount(money)}` },
      ...(item
        ? [
            {
              key: 'prize',
              label:
                item.money === null ? ('gyms.prize' as const) : ('gyms.prizeRepeated' as const),
              value:
                item.money === null ? this.items.item(item.id) : `+₽${this.amount(item.money)}`,
            },
          ]
        : []),
    ];
  });

  /** On phones the berries only fit with everything closer together */
  protected readonly tight = computed(() => this.phone() && !!this.result().berries);

  private name(): string {
    return (this.face()?.name[this.language.language()] ?? '').toLocaleUpperCase();
  }

  private amount(value: number): string {
    return formatAmount(value, this.language.language());
  }
}
