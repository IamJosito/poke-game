import { NgOptimizedImage } from '@angular/common';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';

/** Why the Pokémon of the last level cannot be claimed: there is no slot left for them */
@Component({
  selector: 'app-boxes-full-notice',
  templateUrl: './boxes-full-notice.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, PgIconComponent, TranslatePipe],
})
export class BoxesFullNoticeComponent {
  readonly sprites = input.required<string[]>();
  readonly closed = output<void>();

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
