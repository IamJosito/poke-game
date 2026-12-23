import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { TranslationKey } from '../../../i18n/translations';
import { AmountPipe } from '../../AmountPipe/amount.pipe';
import { HeldItemIconComponent } from '../../HeldItems/held-item-icon';
import { HeldItemNames } from '../../HeldItems/held-item-names';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';

/** What is said for as many rare items as there are to choose from */
const TEXTS: Record<number, { text: TranslationKey; note: TranslationKey }> = {
  0: { text: 'reputation.rareNone', note: 'reputation.rareNoneNote' },
  1: { text: 'reputation.rareOne', note: 'reputation.rareOneNote' },
  2: { text: 'reputation.rareTwo', note: 'reputation.rareTwoNote' },
  3: { text: 'reputation.rareThree', note: 'reputation.rareThreeNote' },
};

/**
 * The rare item to choose at a level of reputation, for good. With none left to choose it pays
 * money. Closing it leaves the choice for another time.
 */
@Component({
  selector: 'app-rare-choice',
  templateUrl: './rare-choice.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AmountPipe, HeldItemIconComponent, PgIconComponent, TranslatePipe],
})
export class RareChoiceComponent {
  protected readonly names = inject(HeldItemNames);

  readonly level = input.required<number>();
  readonly options = input.required<readonly string[]>();
  /** What it pays when there are no options */
  readonly money = input<number | null>(null);
  readonly problem = input<TranslationKey | null>(null);
  readonly busy = input(false);
  /** The item, or `null` for the money */
  readonly chosen = output<string | null>();
  readonly closed = output<void>();

  protected readonly texts = computed(() => TEXTS[Math.min(this.options().length, 3)]);
  /** Nothing until the trainer says so, as it cannot be undone; forgotten if it is no longer an option */
  protected readonly picked = linkedSignal<readonly string[], string | null>({
    source: this.options,
    computation: (options, previous) =>
      options.find((option) => option === previous?.value) ?? null,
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
