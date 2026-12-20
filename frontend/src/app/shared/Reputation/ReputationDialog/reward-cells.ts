import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MAX_REPUTATION_LEVEL } from '../../../models/reputation.model';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { RewardIconComponent } from './reward-icon';
import { RewardView } from './reward-view';

/** A cell and the space after it */
const CELL_STEP = 104;

/**
 * The rewards on wide screens: levels 1 to 99 in a row that scrolls, a line of progress under
 * them and the strip of the last level. With the Boxes full, the last level joins the row
 */
@Component({
  selector: 'app-reward-cells',
  templateUrl: './reward-cells.html',
  styleUrl: './reward-cells.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RewardIconComponent],
})
export class RewardCellsComponent {
  readonly rewards = input.required<RewardView[]>();
  readonly level = input.required<number>();
  readonly boxesFull = input(false);
  /** A claim is on its way */
  readonly busy = input(false);
  /** The level the row starts at, counting the two before it */
  readonly focus = input.required<number>();
  readonly claim = output<number>();

  protected readonly levels = computed(() =>
    this.rewards().filter((reward) => reward.level < MAX_REPUTATION_LEVEL),
  );
  protected readonly last = computed(() =>
    this.rewards().find((reward) => reward.level === MAX_REPUTATION_LEVEL),
  );
  /** Reached, but there is no room for its Pokémon */
  protected readonly blocked = computed(() =>
    this.boxesFull() && this.last()?.state === 'claimable' ? this.last() : null,
  );

  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly scrolled = signal({ left: 0, width: 0 });

  /** The line goes as far as the cells reached among the ones in view */
  protected readonly progress = computed(() => {
    const level = this.level();
    const { left, width } = this.scrolled();
    if (level >= MAX_REPUTATION_LEVEL || !width) {
      return Math.min(100, level);
    }
    return Math.min(100, Math.max(0, ((level * CELL_STEP - left) / width) * 100));
  });

  constructor() {
    afterNextRender(() => {
      const index = this.levels().findIndex((reward) => reward.level === this.focus());
      const list = this.list().nativeElement;
      list.scrollLeft = index < 0 ? list.scrollWidth : Math.max(0, index - 2) * CELL_STEP;
      this.measure();
    });
  }

  protected measure(): void {
    const { scrollLeft, clientWidth } = this.list().nativeElement;
    this.scrolled.set({ left: scrollLeft, width: clientWidth });
  }
}
