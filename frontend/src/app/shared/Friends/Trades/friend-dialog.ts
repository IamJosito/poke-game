import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TranslationKey } from '../../../i18n/translations';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';

/**
 * The frame of the dialogs about a friend: a title with «Close», the content and the
 * buttons (`dialogFooter`), with an icon before the title if it is given one (`dialogIcon`). On phones it comes from the bottom, as wide as the screen.
 */
@Component({
  selector: 'app-friend-dialog',
  template: `
    <!-- Without \`showModal\` the dialog still has to be visible, hence the fixed position -->
    <dialog
      #dialog
      class="pg-dlg fixed inset-0 z-50 h-fit max-h-[calc(var(--svh)-1rem)] overflow-hidden max-md:!inset-x-0 max-md:!bottom-0 max-md:!top-auto max-md:!m-0 max-md:!max-h-[min(780px,calc(var(--svh)-1rem))] max-md:!w-full max-md:!rounded-b-none max-md:!rounded-t-[24px] max-md:pb-[max(34px,env(safe-area-inset-bottom))]"
      [class.max-md:h-[780px]]="tall()"
      [style.width]="'min(' + width() + 'px, calc(var(--vw) - 1rem))'"
      [attr.aria-label]="heading()"
      (cancel)="close($event)"
    >
      <header class="shrink-0">
        <ng-content select="[dialogIcon]" />
        <h2 class="min-w-0 flex-1 break-words">{{ heading() }}</h2>
        <button
          type="button"
          class="pg-icb max-md:!h-11 max-md:!w-11"
          [attr.aria-label]="'common.close' | translate"
          (click)="close()"
          data-close-x
        >
          <app-pg-icon name="close" [size]="20" />
        </button>
      </header>
      <ng-content />
      <footer class="shrink-0">
        <button
          type="button"
          class="pg-btn pg-lt max-md:min-h-12 max-md:flex-1 max-md:!px-2.5"
          (click)="close()"
          data-cancel
        >
          {{ closeLabel() | translate }}
        </button>
        <ng-content select="[dialogFooter]" />
      </footer>
    </dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe],
})
export class FriendDialogComponent {
  readonly heading = input.required<string>();
  /** In pixels, on wide screens */
  readonly width = input.required<number>();
  /** On phones it always takes 780 px */
  readonly tall = input(false);
  /** What the button that changes nothing says */
  readonly closeLabel = input<TranslationKey>('common.cancel');
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** Escape too: the parent removes the dialog */
  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }
}
