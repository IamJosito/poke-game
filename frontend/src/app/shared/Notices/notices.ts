import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { LiveTradeComponent } from '../../LiveTrade/live-trade';
import { SoundService } from '../../sound/sound.service';
import { LiveTradeStore } from '../../store/live-trade.store';
import { NoticeStore } from '../../store/notice.store';
import { FriendAnswerComponent } from './FriendAnswer/friend-answer';
import { GiftNoticeComponent } from './GiftNotice/gift-notice';
import { OverDialogsDirective } from './over-dialogs';
import { ResetNoticeComponent } from './ResetNotice/reset-notice';
import { TradeCancelledComponent } from './TradeCancelled/trade-cancelled';
import { TradeInvitationComponent } from './TradeInvitation/trade-invitation';

/** How many answers of friends are on screen at once; the rest wait for their turn */
const MAX_ANSWERS = 3;

/**
 * What an admin did to the account and what friends answered, as soon as it happens and never over
 * a minigame, and the trades in person: the invitation, which does go over anything, and the room.
 * Mounted once, by the app, out of the initial bundle: it opens the stream of notices
 * while there is a session.
 */
@Component({
  selector: 'app-notices',
  template: `
    @if (store.showing(); as shown) {
      @if (shown.kind === 'RESET') {
        <app-reset-notice (closed)="store.close()" />
      } @else {
        <app-gift-notice [notices]="shown.notices" (closed)="store.close()" />
      }
    }
    @if (answers().length || live.invitation() || live.cancelled().length) {
      <div
        appOverDialogs
        role="status"
        class="pg-text pointer-events-none fixed inset-x-3 bottom-auto top-[calc(env(safe-area-inset-top)+71px)] m-0 flex h-auto w-auto flex-col gap-3 overflow-visible border-0 bg-transparent p-0 md:left-auto md:right-6 md:top-[78px] md:w-[360px]"
      >
        @if (live.invitation(); as invitation) {
          <app-trade-invitation
            [invitation]="invitation"
            [busy]="live.answering()"
            (accepted)="live.accept()"
            (rejected)="live.reject()"
            (closed)="live.closeInvitation()"
          />
        }
        @for (trade of live.cancelled(); track trade.id) {
          <app-trade-cancelled [friend]="trade.friend" (closed)="live.closeCancelled(trade.id)" />
        }
        @for (notice of answers(); track notice.id) {
          <app-friend-answer [notice]="notice" (closed)="store.closeAnswer(notice.id)" />
        }
      </div>
    }
    <!-- Over the page, which waits under it as it was -->
    @defer (when live.inside(); prefetch on idle) {
      @if (live.inside()) {
        <app-live-trade />
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FriendAnswerComponent,
    GiftNoticeComponent,
    LiveTradeComponent,
    OverDialogsDirective,
    ResetNoticeComponent,
    TradeCancelledComponent,
    TradeInvitationComponent,
  ],
})
export class NoticesComponent {
  protected readonly store = inject(NoticeStore);
  protected readonly live = inject(LiveTradeStore);
  protected readonly answers = computed(() => this.store.answers().slice(0, MAX_ANSWERS));
  private readonly sound = inject(SoundService);
  /** The latest answer that has sounded */
  private heard = 0;

  constructor() {
    // Once for all the ones that come together
    effect(() => {
      const latest = Math.max(0, ...this.answers().map(({ id }) => id));
      if (latest > this.heard) {
        this.heard = latest;
        this.sound.play('friendNotice');
      }
    });
  }
}
