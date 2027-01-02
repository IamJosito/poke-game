import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslationKey } from '../i18n/translations';
import { LanguageService } from '../services/language.service';
import { HeldItemIconComponent } from '../shared/HeldItems/held-item-icon';
import { HeldItemNames } from '../shared/HeldItems/held-item-names';
import { LeaderAvatarComponent } from '../shared/LeaderSprite/leader-avatar';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { formatAmount } from '../shared/Reputation/format-amount';
import { ToastService } from '../shared/Toast/toast.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TournamentStore } from '../store/tournament.store';
import {
  roundKey,
  TOURNAMENT_BRACKET_PATH,
  TOURNAMENT_PATH,
  TOURNAMENT_TEAM_PATH,
} from '../Tournament/rounds';
import { TournamentView } from './battle-view';
import { rivalOf } from './trainer-presentation';
import { BoostTagComponent } from '../shared/Reputation/Tiers/boost-tag';
import { ReputationBoost } from '../models/reputation.model';

type Cell = { key: string; label: TranslationKey; value: string };

/** What came of a battle of the tournament, in the block under the scene: a round won, out of it, or all of it won */
@Component({
  selector: 'app-tournament-result',
  templateUrl: './tournament-result.html',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HeldItemIconComponent,
    LeaderAvatarComponent,
    PgIconComponent,
    RouterLink,
    TranslatePipe,
    BoostTagComponent,
  ],
  host: { class: 'pg-out', role: 'status', 'data-bt': 'card' },
})
export class TournamentResultComponent {
  private readonly language = inject(LanguageService);
  private readonly items = inject(HeldItemNames);
  private readonly store = inject(TournamentStore);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);

  readonly match = input.required<TournamentView>();
  /** The reputation won, which only the last round gives */
  /** What multiplied it */
  readonly boost = input<ReputationBoost>();
  readonly reputation = input(0);
  /** The buttons wait, dimmed, until everything has been told */
  readonly ready = input(false);
  readonly phone = input(false);

  protected readonly bracketPath = TOURNAMENT_BRACKET_PATH;
  /** Another one is being drawn */
  protected readonly starting = signal(false);

  protected readonly ending = computed((): 'round' | 'out' | 'champion' => {
    const { won, champion } = this.match().end;
    return champion ? 'champion' : won ? 'round' : 'out';
  });
  protected readonly rival = computed(() => rivalOf(this.match()));

  protected readonly title = computed(() => {
    const text = this.language.translate.bind(this.language);
    const { round, item } = this.match().end;
    switch (this.ending()) {
      case 'round':
        return text('tournament.roundWon');
      case 'out':
        return text(roundKey('out', round));
      default:
        return item?.id
          ? text('tournament.rareItem', { item: this.items.item(item.id) })
          : text('tournament.extraMoney', { money: this.amount(item?.money ?? 0) });
    }
  });
  protected readonly text = computed((): TranslationKey => {
    const { round, item } = this.match().end;
    switch (this.ending()) {
      case 'round':
        return roundKey('to', round + 1) as TranslationKey;
      case 'out':
        return 'tournament.keepsMoney';
      default:
        return item?.id ? 'tournament.inBag' : 'tournament.everyRare';
    }
  });
  protected readonly cells = computed((): Cell[] => {
    const { round, money, earned } = this.match().end;
    const of = (number: number) => this.language.translate('tournament.of', { number });
    if (this.ending() === 'out') {
      return [
        { key: 'rounds', label: 'tournament.roundsWon', value: of(round - 1) },
        { key: 'money', label: 'tournament.moneyWon', value: `₽${this.amount(earned)}` },
      ];
    }
    return [
      {
        key: 'rounds',
        label: this.ending() === 'round' ? 'tournament.round' : 'tournament.rounds',
        value: of(round),
      },
      { key: 'money', label: 'battle.money', value: `+₽${this.amount(money)}` },
      ...(this.reputation()
        ? [
            {
              key: 'reputation',
              label: 'battle.reputation' as const,
              value: `+${this.reputation()}`,
            },
          ]
        : []),
    ];
  });

  private amount(value: number): string {
    return formatAmount(value, this.language.language());
  }

  protected async another(): Promise<void> {
    if (this.starting()) {
      return;
    }
    this.starting.set(true);
    const refused = await this.store.start();
    this.starting.set(false);
    if (refused === '') {
      this.toasts.error(this.language.translate('tournament.failed'));
      return;
    }
    // Refused, as when there is one already from another tab, its page tells how it is
    void this.router.navigateByUrl(refused === null ? TOURNAMENT_TEAM_PATH : TOURNAMENT_PATH);
  }
}
