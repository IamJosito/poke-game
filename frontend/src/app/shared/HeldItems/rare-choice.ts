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
import { TranslationKey } from '../../i18n/translations';
import { AmountPipe } from '../AmountPipe/amount.pipe';
import { HeldItemIconComponent } from './held-item-icon';
import { HeldItemNames } from './held-item-names';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** What is said for as many rare items as there are to choose from, by what gives them */
const TEXTS: Record<'reputation' | 'battle', readonly TranslationKey[]> = {
  reputation: [
    'reputation.rareNone',
    'reputation.rareOne',
    'reputation.rareTwo',
    'reputation.rareThree',
  ],
  battle: [
    'battleRare.chooseNone',
    'battleRare.chooseOne',
    'battleRare.chooseTwo',
    'battleRare.chooseThree',
  ],
};
const NOTES: readonly TranslationKey[] = [
  'reputation.rareNoneNote',
  'reputation.rareOneNote',
  'reputation.rareTwoNote',
  'reputation.rareThreeNote',
];

/**
 * The rare item to choose for a level of reputation, or for the battles won, for good. With none left to choose it pays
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

  /** What gives it */
  readonly kind = input<'reputation' | 'battle'>('reputation');
  readonly heading = input.required<string>();
  /** Why it is given, before what there is to choose from */
  readonly lead = input.required<string>();
  readonly options = input.required<readonly string[]>();
  /** What it pays when there are no options */
  readonly money = input<number | null>(null);
  readonly problem = input<TranslationKey | null>(null);
  readonly busy = input(false);
  /** The item, or `null` for the money */
  readonly chosen = output<string | null>();
  readonly closed = output<void>();

  private readonly count = computed(() => Math.min(this.options().length, 3));
  protected readonly text = computed(() => TEXTS[this.kind()][this.count()]);
  protected readonly note = computed(() => NOTES[this.count()]);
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
