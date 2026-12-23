import { NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { MAX_REPUTATION_LEVEL } from '../../models/reputation.model';
import { LanguageService } from '../../services/language.service';
import { ReputationRewardsStore } from '../../store/reputation-rewards.store';
import { ReputationStore } from '../../store/reputation.store';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { ScreenComponent } from '../Screen/screen.component';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { HeldItemIconComponent } from '../HeldItems/held-item-icon';
import { HeldItemNames } from '../HeldItems/held-item-names';
import { ToastService } from '../Toast/toast.service';
import { formatAmount } from './format-amount';
import { BoxesFullNoticeComponent } from './ReputationDialog/boxes-full-notice';
import { RareChoiceComponent } from './ReputationDialog/rare-choice';
import { RewardCardComponent } from './ReputationDialog/reward-card';
import { injectRewardView } from './ReputationDialog/reward-view';

/**
 * The reputation and its rewards: the level, the reward of each one in a list that scrolls, the
 * one of the last level under it, and a way to claim them all. Some levels also have a rare item to
 * choose, in a dialog of its own.
 */
@Component({
  selector: 'app-reputation-page',
  templateUrl: './reputation-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgOptimizedImage,
    NgTemplateOutlet,
    ScreenComponent,
    PgIconComponent,
    TranslatePipe,
    BoxesFullNoticeComponent,
    HeldItemIconComponent,
    RareChoiceComponent,
    RewardCardComponent,
  ],
  // Each visit asks for the rewards again
  providers: [ReputationRewardsStore],
})
export class ReputationPageComponent {
  private readonly reputationStore = inject(ReputationStore);
  protected readonly store = inject(ReputationRewardsStore);
  private readonly language = inject(LanguageService);
  private readonly view = injectRewardView();
  private readonly names = inject(HeldItemNames);
  private readonly toasts = inject(ToastService);

  protected readonly rewards = computed(() => (this.store.list()?.rewards ?? []).map(this.view));
  /** The levels of the list; the last one has a panel of its own */
  protected readonly levels = computed(() =>
    this.rewards().filter(({ level }) => level < MAX_REPUTATION_LEVEL),
  );
  protected readonly last = computed(() =>
    this.rewards().find(({ level }) => level === MAX_REPUTATION_LEVEL),
  );
  protected readonly pending = computed(() => this.store.list()?.pending ?? 0);

  /** The level, the points and how far the next one is */
  protected readonly status = computed(() => {
    const reputation = this.reputationStore.reputation();
    if (!reputation) {
      return null;
    }
    const { level, points, next } = reputation;
    const language = this.language.language();
    return {
      level,
      maxed: level >= MAX_REPUTATION_LEVEL,
      points: formatAmount(points, language),
      next: formatAmount(next, language),
      percent: next ? Math.min(100, Math.max(0, (points / next) * 100)) : 100,
    };
  });

  /** The level whose card is on screen */
  private readonly claimedLevel = signal<number | null>(null);
  protected readonly claimed = computed(() =>
    this.rewards().filter(({ level }) => level === this.claimedLevel()),
  );
  protected readonly refused = signal(false);
  /** The levels whose rare item is to be chosen, one dialog after another */
  private readonly choosing = signal<readonly number[]>([]);
  protected readonly choice = computed(() => {
    const [level] = this.choosing();
    const reward = this.rewards().find((other) => other.level === level);
    // A list, so each level gets a dialog of its own
    return !this.refused() && reward?.choice?.state === 'claimable'
      ? [{ level, options: reward.choice.options, money: reward.choice.money }]
      : [];
  });
  protected readonly choiceProblem = signal<TranslationKey | null>(null);
  /** All the rewards are being claimed, one after another */
  protected readonly claimingAll = signal(false);
  protected readonly busy = computed(() => this.claimingAll() || this.store.claiming() !== null);

  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  private placed = false;

  constructor() {
    this.reputationStore.show();
    void this.store.load();
    // The list starts two before the first reward to claim, or else the current level
    afterRenderEffect(() => {
      const list = this.list()?.nativeElement;
      if (!list || this.placed || !this.levels().length) {
        return;
      }
      this.placed = true;
      const focus =
        this.rewards().find(({ status }) => status === 'claimable')?.level ??
        this.store.list()!.level;
      const index = this.levels().findIndex(({ level }) => level === focus);
      const first = list.children[0] as HTMLElement;
      const start = list.children[
        index < 0 ? this.levels().length - 1 : Math.max(0, index - 2)
      ] as HTMLElement;
      list.scrollTop = start.offsetTop - first.offsetTop;
    });
  }

  /**
   * One reward, shown on its card once it is the trainer's, or followed by its rare item to choose
   * when the level has one
   */
  protected async claim(level: number): Promise<void> {
    const reward = this.rewards().find((other) => other.level === level);
    if (this.busy() || (reward?.state === 'claimable' && !(await this.send(level)))) {
      return;
    }
    if (reward?.choice?.state === 'claimable') {
      this.choose([level]);
    } else {
      this.claimedLevel.set(level);
    }
  }

  /**
   * Every pending reward, from the lowest level up, and then the rare items one by one. It stops at
   * the first one that fails, but full Boxes only keep the last level
   */
  protected async claimAll(): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.claimingAll.set(true);
    const levels = this.rewards()
      .filter(({ state }) => state === 'claimable')
      .map(({ level }) => level)
      .sort((a, b) => a - b);
    let failed = false;
    for (const level of levels) {
      if (!(await this.send(level))) {
        failed = !this.refused();
        break;
      }
    }
    this.claimingAll.set(false);
    if (!failed) {
      this.choose(
        this.rewards()
          .filter(({ choice }) => choice?.state === 'claimable')
          .map(({ level }) => level)
          .sort((a, b) => a - b),
      );
    }
  }

  /** The pending reward of the lowest level */
  protected claimNext(): void {
    const next = this.rewards().find(({ status }) => status === 'claimable');
    this.claimedLevel.set(null);
    if (next) {
      void this.claim(next.level);
    }
  }

  protected closeCard(): void {
    this.claimedLevel.set(null);
  }

  private choose(levels: readonly number[]): void {
    this.choiceProblem.set(null);
    this.choosing.set(levels);
  }

  /** The rare item is given, or its money, and the next level to choose comes */
  protected async take(level: number, itemId: string | null): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.choiceProblem.set(null);
    const outcome = await this.store.choose(level, itemId);
    if (outcome.status === 'chosen') {
      const amount = formatAmount(outcome.money ?? 0, this.language.language());
      this.toasts.success(
        outcome.itemId && outcome.money === null
          ? this.language.translate('reputation.rareGiven', {
              item: this.names.item(outcome.itemId),
            })
          : this.language.translate('reputation.rarePaid', { amount }),
      );
      this.skipChoice();
    } else {
      this.choiceProblem.set(
        outcome.status === 'changed' ? 'reputation.rareChanged' : 'reputation.claimError',
      );
    }
  }

  /** Closed without choosing: it waits for another time, and the next level to choose comes */
  protected skipChoice(): void {
    this.choose(this.choosing().slice(1));
  }

  private async send(level: number): Promise<boolean> {
    if (level === MAX_REPUTATION_LEVEL && this.store.list()?.boxesFull) {
      this.refused.set(true);
      return false;
    }
    const { status } = await this.store.claim(level);
    if (status === 'boxesFull') {
      this.refused.set(true);
    }
    return status === 'claimed';
  }
}
