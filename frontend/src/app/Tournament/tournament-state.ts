import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { EmptyStateComponent } from '../shared/EmptyState/empty-state';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { AuthStore } from '../store/auth.store';
import { TournamentStore } from '../store/tournament.store';

/** What the pages of the tournament show while there is none: no account, still loading or not loaded */
@Component({
  selector: 'app-tournament-state',
  template: `
    @if (!authStore.isLoggedIn()) {
      <section class="pg-panel flex flex-col items-center gap-3 p-6 text-center" data-guest>
        <p class="m-0 font-bold">{{ 'tournament.guest' | translate }}</p>
        <button type="button" class="pg-btn" (click)="authStore.openLogin()">
          {{ 'common.logIn' | translate }}
        </button>
      </section>
    } @else if (store.failed()) {
      <app-empty-state
        [heading]="'tournament.loadFailed' | translate"
        [message]="'errors.unknown' | translate"
        data-failed
      >
        <app-pg-icon emptyIcon name="warning" [size]="40" />
        <button emptyAction type="button" class="pg-btn" (click)="store.load()" data-retry>
          {{ 'common.retry' | translate }}
        </button>
      </app-empty-state>
    } @else {
      <p class="pg-panel mx-auto w-fit text-xl font-bold" role="status">
        {{ 'tournament.loading' | translate }}
      </p>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyStateComponent, PgIconComponent, TranslatePipe],
})
export class TournamentStateComponent {
  protected readonly authStore = inject(AuthStore);
  protected readonly store = inject(TournamentStore);
}
