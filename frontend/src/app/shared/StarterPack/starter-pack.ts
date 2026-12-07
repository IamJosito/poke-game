import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { InventoryStore } from '../../store/inventory.store';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/**
 * Tells a new trainer about the Poké Balls they were given to start with, once: the server gives
 * the starter pack the first time it is asked for the inventory.
 */
@Component({
  selector: 'app-starter-pack',
  templateUrl: './starter-pack.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
})
export class StarterPackComponent {
  protected readonly inventory = inject(InventoryStore);

  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    this.inventory.show();
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterRenderEffect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (dialog && !dialog.open) {
        dialog.showModal?.();
      }
    });
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.inventory.dismissStarterPack();
  }
}
