import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { loadHeldItems } from '../catalog/held-items';
import { LanguageService } from '../services/language.service';
import { ConfirmDialogComponent } from '../shared/ConfirmDialog/confirm-dialog';
import { HeldItemIconComponent } from '../shared/HeldItems/held-item-icon';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { formatAmount } from '../shared/Reputation/format-amount';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { ToastService } from '../shared/Toast/toast.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TournamentStore } from '../store/tournament.store';
import { defeatText, roundKey, TOURNAMENT_BRACKET_PATH, TOURNAMENT_TEAM_PATH } from './rounds';
import { tournamentPage } from './tournament-page';
import { TournamentStateComponent } from './tournament-state';

/**
 * The way into the Torneo Random, at /battles/tournament: its rules and prizes, and the one left
 * halfway, to go on with it or leave it. Without the eight medals it leads to the battles
 */
@Component({
  selector: 'app-tournament',
  templateUrl: './tournament.component.html',
  styleUrl: './tournament.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ConfirmDialogComponent,
    HeldItemIconComponent,
    PgIconComponent,
    RouterLink,
    ScreenComponent,
    TournamentStateComponent,
    TranslatePipe,
  ],
})
export class TournamentComponent {
  protected readonly store = inject(TournamentStore);
  protected readonly phone = inject(PHONE_SCREEN);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);

  protected readonly bracketPath = TOURNAMENT_BRACKET_PATH;
  protected readonly roundKey = roundKey;
  protected readonly rules = [
    { label: 'tournament.entrants', value: null },
    { label: 'tournament.rounds', value: 'tournament.fromRound16' },
    { label: 'tournament.level', value: 'tournament.sameLevel' },
    { label: 'tournament.teams', value: 'tournament.random' },
  ] as const;

  /** What each round pays */
  protected readonly prizes = computed(() => {
    const rewards = this.store.tournament()?.rewards;
    return (rewards?.rounds ?? []).map((money, index) => ({
      round: index + 1,
      money: `₽${this.amount(money)}`,
    }));
  });
  /** What winning it pays: money instead of the item when the player has them all */
  protected readonly finalPrize = computed(() => {
    const { money = 0, item } = this.store.tournament()?.rewards.win ?? {};
    return item?.money
      ? this.language.translate('tournament.andMoney', {
          money: this.amount(money),
          more: this.amount(item.money),
        })
      : this.language.translate('tournament.andItem', { money: this.amount(money) });
  });
  protected readonly wins = computed(() => {
    const count = (this.store.run()?.round ?? 1) - 1;
    return this.language.translate(count === 1 ? 'tournament.oneWin' : 'tournament.wins', {
      count,
    });
  });

  /** The question before leaving the tournament is on screen */
  protected readonly asking = signal(false);
  /** The server is being asked to start one or to leave it */
  protected readonly waiting = signal(false);
  protected readonly leaveText = computed(() => {
    const { battle = false, earned = 0 } = this.store.run() ?? {};
    const lost = this.language.translate(
      battle ? 'tournament.leaveHalfway' : 'tournament.leaveText',
    );
    const kept = earned
      ? this.language.translate('tournament.leaveMoney', { money: this.amount(earned) })
      : this.language.translate('tournament.leaveNoMoney');
    return `${lost} ${kept}`;
  });

  constructor() {
    tournamentPage(({ open, run }) => (open || run ? null : '/battles'));
    // For the picture of the rare item
    void loadHeldItems().catch(() => []);
  }

  private amount(value: number): string {
    return formatAmount(value, this.language.language());
  }

  protected async start(): Promise<void> {
    if (this.waiting()) {
      return;
    }
    this.waiting.set(true);
    const refused = await this.store.start();
    this.waiting.set(false);
    if (refused === null) {
      void this.router.navigateByUrl(TOURNAMENT_TEAM_PATH);
    } else if (refused) {
      // It has changed, as in another tab: the page tells how it is now
      void this.store.load();
    } else {
      this.toasts.error(this.language.translate('tournament.failed'));
    }
  }

  protected async leave(): Promise<void> {
    if (this.waiting()) {
      return;
    }
    this.waiting.set(true);
    const end = await this.store.leave();
    this.waiting.set(false);
    this.asking.set(false);
    if (end) {
      this.toasts.success(defeatText(end, this.language));
    } else if (this.store.run()) {
      this.toasts.error(this.language.translate('tournament.failed'));
    }
  }
}
