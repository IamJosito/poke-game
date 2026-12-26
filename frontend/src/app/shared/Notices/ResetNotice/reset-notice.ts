import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  output,
  viewChild,
} from '@angular/core';
import { TranslationKey } from '../../../i18n/translations';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';

/** What a reset takes away, always the same */
const LOST: readonly TranslationKey[] = [
  'notices.lostPokemon',
  'notices.lostItems',
  'notices.lostMoney',
  'notices.lostCosmetics',
];

/** Modal, in red, that tells the account its progress was reset by an admin */
@Component({
  selector: 'app-reset-notice',
  templateUrl: './reset-notice.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PgIconComponent],
})
export class ResetNoticeComponent {
  readonly closed = output<void>();
  protected readonly lost = LOST;

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }
}
