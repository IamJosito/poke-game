import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TranslationKey } from '../i18n/translations';
import { WonRare } from '../models/battle.model';
import { AmountPipe } from '../shared/AmountPipe/amount.pipe';
import { HeldItemIconComponent } from '../shared/HeldItems/held-item-icon';
import { HeldItemNames } from '../shared/HeldItems/held-item-names';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';

/** The rare items whose name is feminine in Spanish, for the text that agrees with it */
const FEMININES = new Set([
  'choice-band',
  'choice-specs',
  'life-orb',
  'expert-belt',
  'focus-sash',
  'heavy-duty-boots',
]);

/** The rare item a battle has given at random, or the money for one the trainer already had */
@Component({
  selector: 'app-rare-won',
  templateUrl: './rare-won.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AmountPipe, HeldItemIconComponent, PgIconComponent, TranslatePipe],
})
export class RareWonComponent {
  protected readonly names = inject(HeldItemNames);

  readonly rare = input.required<WonRare>();
  readonly closed = output<void>();
  readonly toBag = output<void>();

  protected readonly repeated = computed(() => this.rare().money !== undefined);
  protected readonly name = computed(() => this.names.item(this.rare().itemId));
  protected readonly saved = computed((): TranslationKey => {
    const { itemId } = this.rare();
    const feminine = FEMININES.has(itemId);
    if (this.names.isPlural(itemId)) {
      return feminine ? 'battleRare.savedFeminines' : 'battleRare.savedMasculines';
    }
    return feminine ? 'battleRare.savedFeminine' : 'battleRare.savedMasculine';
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
