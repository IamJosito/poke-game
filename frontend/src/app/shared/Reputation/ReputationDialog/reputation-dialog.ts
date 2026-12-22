import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MAX_REPUTATION_LEVEL, Reputation } from '../../../models/reputation.model';
import { LanguageService } from '../../../services/language.service';
import { ReputationRewardsStore } from '../../../store/reputation-rewards.store';
import { PHONE_SCREEN } from '../../phone-screen';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { BoxesFullNoticeComponent } from './boxes-full-notice';
import { RewardCardComponent } from './reward-card';
import { RewardCellsComponent } from './reward-cells';
import { RewardRowsComponent } from './reward-rows';
import { formatAmount } from '../format-amount';
import { injectRewardView } from './reward-view';

/**
 * Modal opened from the reputation in the title bar, as a battle pass: the level, and the reward
 * of each one, claimed one at a time
 */
@Component({
  selector: 'app-reputation-dialog',
  templateUrl: './reputation-dialog.html',
  styleUrl: './reputation-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    BoxesFullNoticeComponent,
    RewardCardComponent,
    RewardCellsComponent,
    RewardRowsComponent,
  ],
  providers: [ReputationRewardsStore],
})
export class ReputationDialogComponent {
  readonly reputation = input.required<Reputation>();
  /** On a page of its own instead of over another one: no backdrop, and no way to close it */
  readonly page = input(false);
  readonly closed = output<void>();

  protected readonly store = inject(ReputationRewardsStore);
  private readonly language = inject(LanguageService);
  private readonly isPhone = inject(PHONE_SCREEN);
  protected readonly phone = signal(this.isPhone());
  private readonly view = injectRewardView();

  protected readonly rewards = computed(() => (this.store.list()?.rewards ?? []).map(this.view));
  /** Where the list starts: the first reward to claim, or else the current level */
  protected readonly focus = computed(
    () =>
      this.rewards().find(({ state }) => state === 'claimable')?.level ??
      this.store.list()?.level ??
      1,
  );
  protected readonly maxed = computed(() => this.reputation().level >= MAX_REPUTATION_LEVEL);
  protected readonly bar = computed(() => {
    const { level, points, next } = this.reputation();
    const language = this.language.language();
    return {
      level,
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
  protected readonly legends = computed(
    () => this.rewards().find(({ level }) => level === MAX_REPUTATION_LEVEL)?.legends ?? [],
  );

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  /** Whether the press that may become a click started outside the dialog */
  private pressedOutside = false;

  constructor() {
    void this.store.load();
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      return this.page() ? dialog.show?.() : dialog.showModal?.();
    });
  }

  protected measure(): void {
    this.phone.set(this.isPhone());
  }

  protected async claim(level: number): Promise<void> {
    if (this.store.claiming() !== null) {
      return;
    }
    if (level === MAX_REPUTATION_LEVEL && this.store.list()?.boxesFull) {
      this.refuse();
      return;
    }
    const outcome = await this.store.claim(level);
    if (outcome.status === 'claimed') {
      this.claimedLevel.set(level);
    } else if (outcome.status === 'boxesFull') {
      this.refuse();
    } else {
      this.claimedLevel.set(null);
    }
  }

  /** The pending reward of the lowest level */
  protected claimNext(): void {
    const next = this.rewards().find(({ state }) => state === 'claimable');
    if (next) {
      void this.claim(next.level);
    } else {
      this.closeCard();
    }
  }

  protected closeCard(): void {
    this.claimedLevel.set(null);
  }

  private refuse(): void {
    this.claimedLevel.set(null);
    this.refused.set(true);
  }

  protected press(event: MouseEvent): void {
    this.pressedOutside = this.isOutside(event);
  }

  /** A click on the backdrop closes; a drag that merely ends there does not */
  protected clickOutside(event: MouseEvent): void {
    if (!this.page() && this.pressedOutside && this.isOutside(event)) {
      this.close();
    }
  }

  protected close(event?: Event): void {
    // Escape: the parent removes the dialog
    event?.preventDefault();
    this.closed.emit();
  }

  /** The backdrop reports the dialog as its target, so only the position tells them apart */
  private isOutside({ target, clientX, clientY }: MouseEvent): boolean {
    const dialog = this.dialog().nativeElement;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return (
      target === dialog && (clientX < left || clientX > right || clientY < top || clientY > bottom)
    );
  }
}
