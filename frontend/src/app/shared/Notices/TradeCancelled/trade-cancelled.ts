import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  output,
} from '@angular/core';
import { Friend } from '../../../models/friend.model';
import { FriendAvatarComponent } from '../../Friends/friend-avatar';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { TOAST_DURATION_MS } from '../../Toast/toast.service';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';

/** A trade in person was called off by the friend, who also counts as leaving or not answering */
@Component({
  selector: 'app-trade-cancelled',
  template: `
    <div
      class="pg-toast pg-rd pointer-events-auto"
      style="padding: 12px"
      role="status"
      data-testid="trade-cancelled"
    >
      <app-friend-avatar [friend]="friend()" [size]="46" ring="var(--card)" />
      <p class="min-w-0 flex-1 text-base font-semibold leading-[1.3]">
        {{ 'friends.liveCancelled' | translate }}
      </p>
      <button
        type="button"
        class="pg-icb max-md:!h-11 max-md:!w-11"
        style="background: #fff; color: var(--ink); border-color: var(--ctrl)"
        [attr.aria-label]="'common.close' | translate"
        (click)="closed.emit()"
        data-close-cancelled
      >
        <app-pg-icon name="close" [size]="20" />
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FriendAvatarComponent, PgIconComponent, TranslatePipe],
  host: { class: 'block' },
})
export class TradeCancelledComponent {
  readonly friend = input.required<Friend>();
  readonly closed = output<void>();

  constructor() {
    const timer = setTimeout(() => this.closed.emit(), TOAST_DURATION_MS);
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  }
}
