import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { MAX_REPUTATION_LEVEL } from '../../../models/reputation.model';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { RewardIconComponent } from './reward-icon';
import { RewardView } from './reward-view';

/** The rewards on phones: a list that scrolls, whose last row is the last level */
@Component({
  selector: 'app-reward-rows',
  templateUrl: './reward-rows.html',
  styleUrl: './reward-rows.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RewardIconComponent],
})
export class RewardRowsComponent {
  readonly rewards = input.required<RewardView[]>();
  readonly boxesFull = input(false);
  /** A claim is on its way */
  readonly busy = input(false);
  /** The level the list starts at, counting the two before it */
  readonly focus = input.required<number>();
  readonly claim = output<number>();

  protected readonly levels = computed(() =>
    this.rewards().filter((reward) => reward.level < MAX_REPUTATION_LEVEL),
  );
  protected readonly last = computed(() =>
    this.rewards().find((reward) => reward.level === MAX_REPUTATION_LEVEL),
  );
  protected readonly blocked = computed(
    () => this.boxesFull() && this.last()?.state === 'claimable',
  );

  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');

  constructor() {
    afterNextRender(() => {
      const list = this.list().nativeElement;
      const index = this.rewards().findIndex((reward) => reward.level === this.focus());
      const row = list.children[Math.max(0, index - 2)] as HTMLElement | undefined;
      list.scrollTop = row?.offsetTop ?? 0;
    });
  }
}
