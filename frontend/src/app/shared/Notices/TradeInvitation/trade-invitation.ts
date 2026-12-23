import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { LiveInvitation } from '../../../models/live-trade.model';
import { FriendAvatarComponent } from '../../Friends/friend-avatar';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';

/** How often the time left is looked at */
const TICK_MS = 250;

/** A friend invites to a trade in person: there is a minute to accept or decline it */
@Component({
  selector: 'app-trade-invitation',
  template: `
    <div
      class="pg-toast pointer-events-auto !flex-col !items-stretch !gap-2.5"
      style="padding: 12px; box-shadow: 0 0 0 3px var(--gold), 0 10px 24px rgba(0, 0, 0, 0.4)"
      data-testid="trade-invitation"
    >
      <div class="flex items-center gap-3">
        <app-friend-avatar [friend]="invitation().from" [size]="46" ring="var(--card)" />
        <div class="min-w-0 flex-1" role="alert">
          <p class="break-words text-base leading-[1.3]">
            <b>{{ invitation().from.username }}</b> {{ 'friends.liveInvites' | translate }}
          </p>
          <p class="text-[13px]" style="color: var(--ink2)">
            {{ 'friends.livePauses' | translate }}
          </p>
        </div>
        <button
          type="button"
          class="pg-icb self-start max-md:!h-11 max-md:!w-11"
          style="background: #fff; color: var(--ink); border-color: var(--ctrl)"
          [attr.aria-label]="'common.close' | translate"
          (click)="closed.emit()"
          data-close-invitation
        >
          <app-pg-icon name="close" [size]="20" />
        </button>
      </div>
      <div
        class="flex items-center gap-2"
        role="timer"
        [attr.aria-label]="'friends.liveTimeLeft' | translate: { seconds: seconds() }"
      >
        <span class="flex w-[62px] items-center gap-[5px] font-bold tabular-nums">
          <app-pg-icon name="clock" [size]="18" />{{ clock() }}
        </span>
        <span class="pg-bar min-w-0 flex-1" style="height: 10px; width: auto">
          <i [style.width.%]="(left() / invitation().totalMs) * 100"></i>
        </span>
      </div>
      <div class="flex items-center gap-2.5">
        <button
          type="button"
          class="pg-btn pg-lt flex-1"
          style="min-height: 44px"
          [disabled]="busy()"
          (click)="rejected.emit()"
          data-reject-invitation
        >
          {{ 'friends.reject' | translate }}
        </button>
        <button
          type="button"
          class="pg-btn flex-1"
          style="min-height: 44px"
          [disabled]="busy()"
          (click)="accepted.emit()"
          data-accept-invitation
        >
          {{ 'friends.accept' | translate }}
        </button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FriendAvatarComponent, PgIconComponent, TranslatePipe],
  host: { class: 'block' },
})
export class TradeInvitationComponent {
  readonly invitation = input.required<LiveInvitation>();
  /** It is being answered */
  readonly busy = input(false);
  readonly accepted = output<void>();
  readonly rejected = output<void>();
  /** Out of sight without an answer, or out of time */
  readonly closed = output<void>();

  /** The server says how long is left, so the clocks do not have to agree */
  private readonly endsAt = linkedSignal(() => performance.now() + this.invitation().remainingMs);
  private readonly now = signal(performance.now());
  protected readonly left = computed(() => {
    const { remainingMs } = this.invitation();
    return Math.min(remainingMs, Math.max(0, this.endsAt() - this.now()));
  });
  protected readonly seconds = computed(() => Math.ceil(this.left() / 1000));
  protected readonly clock = computed(
    () => `${Math.floor(this.seconds() / 60)}:${`${this.seconds() % 60}`.padStart(2, '0')}`,
  );

  constructor() {
    const timer = setInterval(() => this.now.set(performance.now()), TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    effect(() => {
      if (this.left() === 0) {
        this.closed.emit();
      }
    });
  }
}
