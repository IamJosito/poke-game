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
import { MAX_REPUTATION_LEVEL } from '../../models/reputation.model';
import { LanguageService } from '../../services/language.service';
import { ReputationRewardsStore } from '../../store/reputation-rewards.store';
import { ReputationStore } from '../../store/reputation.store';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { ScreenComponent } from '../Screen/screen.component';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { formatAmount } from './format-amount';
import { BoxesFullNoticeComponent } from './ReputationDialog/boxes-full-notice';
import { RewardCardComponent } from './ReputationDialog/reward-card';
import { injectRewardView } from './ReputationDialog/reward-view';

/**
 * The reputation and its rewards: the level, the reward of each one in a list that scrolls, the
 * one of the last level under it, and a way to claim them all.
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
        this.rewards().find(({ state }) => state === 'claimable')?.level ??
        this.store.list()!.level;
      const index = this.levels().findIndex(({ level }) => level === focus);
      const first = list.children[0] as HTMLElement;
      const start = list.children[
        index < 0 ? this.levels().length - 1 : Math.max(0, index - 2)
      ] as HTMLElement;
      list.scrollLeft = start.offsetLeft - first.offsetLeft;
      list.scrollTop = start.offsetTop - first.offsetTop;
    });
  }

  /** One reward, shown on its card once it is the trainer's */
  protected async claim(level: number): Promise<void> {
    if (!this.busy() && (await this.send(level))) {
      this.claimedLevel.set(level);
    }
  }

  /** Every pending reward, from the lowest level up; it stops at the first one that fails */
  protected async claimAll(): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.claimingAll.set(true);
    const levels = this.rewards()
      .filter(({ state }) => state === 'claimable')
      .map(({ level }) => level)
      .sort((a, b) => a - b);
    for (const level of levels) {
      if (!(await this.send(level))) {
        break;
      }
    }
    this.claimingAll.set(false);
  }

  /** The pending reward of the lowest level */
  protected claimNext(): void {
    const next = this.rewards().find(({ state }) => state === 'claimable');
    this.claimedLevel.set(null);
    if (next) {
      void this.claim(next.level);
    }
  }

  protected closeCard(): void {
    this.claimedLevel.set(null);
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
