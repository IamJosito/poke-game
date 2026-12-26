import { NgOptimizedImage } from '@angular/common';
import { PgIconComponent } from '../../PgIcon/pg-icon';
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
import { TranslationKey } from '../../../i18n/translations';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { RewardView } from './reward-view';

/** The reward just claimed, over the screen, with the way to the next one */
@Component({
  selector: 'app-reward-card',
  templateUrl: './reward-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, PgIconComponent, TranslatePipe],
})
export class RewardCardComponent {
  readonly reward = input.required<RewardView>();
  readonly pending = input.required<number>();
  readonly busy = input(false);
  readonly next = output<void>();
  readonly closed = output<void>();

  /** Where what was claimed has gone */
  protected readonly saved = computed((): TranslationKey => {
    const { items, money, shinyTokens, pokemon } = this.reward();
    if (pokemon.length) {
      return 'reputation.savedBox';
    }
    if (!items.length) {
      return 'reputation.savedWallet';
    }
    return money || shinyTokens ? 'reputation.savedBoth' : 'reputation.savedBag';
  });

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }
}
