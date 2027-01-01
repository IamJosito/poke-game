import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { PatchNotesService } from '../../PatchNotes/patch-notes.service';
import { SessionStorageService } from '../../services/session-storage.service';
import { DailyGiftStore } from '../../store/daily-gift.store';
import { InventoryStore } from '../../store/inventory.store';
import { StarterStore } from '../../store/starter.store';
import { DailyGiftDialogComponent } from './daily-gift-dialog';

/** Where the gift does not come in: the battles, the minigames and the way into the game */
const BUSY_PAGES = /^\/(battle|arcade|minigames|idle\/mine|starter|login|register)(?:[/?#]|$)/;

/**
 * Brings up the gift of the day when nothing would be covered by it: not before the starter is
 * chosen, nor in a battle or a minigame, nor over another notice.
 */
@Component({
  selector: 'app-daily-gift',
  template: `
    @if (visible()) {
      <app-daily-gift-dialog />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DailyGiftDialogComponent],
})
export class DailyGiftComponent {
  /** Something else has the screen */
  readonly busy = input(false);

  private readonly store = inject(DailyGiftStore);
  private readonly starter = inject(StarterStore);
  private readonly session = inject(SessionStorageService);
  private readonly patchNotes = inject(PatchNotesService);
  private readonly inventory = inject(InventoryStore);
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(({ urlAfterRedirects }) => urlAfterRedirects),
    ),
  );

  protected readonly visible = computed(
    () =>
      this.store.showing() &&
      !this.busy() &&
      !this.patchNotes.open() &&
      // The starter pack is told first
      !this.inventory.starterBatch().length &&
      this.starter.chosen() === true &&
      // Without a page yet there is nothing to be over
      !BUSY_PAGES.test(this.url() ?? (this.router.navigated ? this.router.url : '/starter')),
  );

  constructor() {
    // Some pages never ask whether there is a starter to choose
    effect(() => {
      if (this.session.token() && this.store.showing()) {
        void this.starter.whenKnown();
      }
    });
  }
}
