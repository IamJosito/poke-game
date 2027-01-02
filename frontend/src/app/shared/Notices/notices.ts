import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { FriendBattleComponent } from '../../Battle/FriendBattle/friend-battle';
import { LiveTradeComponent } from '../../LiveTrade/live-trade';
import { SoundService } from '../../sound/sound.service';
import { FriendBattleStore } from '../../store/friend-battle.store';
import { LiveTradeStore } from '../../store/live-trade.store';
import { NoticeStore } from '../../store/notice.store';
import { DailyGiftComponent } from '../DailyGift/daily-gift';
import { AcceptChallengeComponent } from '../Friends/Challenges/accept-challenge';
import { ChallengeNoticeComponent } from './ChallengeNotice/challenge-notice';
import { AnswerNotice, FriendAnswerComponent } from './FriendAnswer/friend-answer';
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
    @if (
      answers().length ||
      invitation() ||
      live.cancelled().length ||
      challenges().length ||
      replies().length
    ) {
      <div
        appOverDialogs
        role="status"
        class="pg-text pointer-events-none fixed inset-x-3 bottom-auto top-[calc(env(safe-area-inset-top)+71px)] m-0 flex h-auto w-auto flex-col gap-3 overflow-visible border-0 bg-transparent p-0 md:left-auto md:right-6 md:top-[78px] md:w-[360px]"
      >
        @if (invitation(); as invitation) {
          <app-trade-invitation
            [invitation]="invitation"
            [busy]="live.answering()"
            (accepted)="live.accept()"
            (rejected)="live.reject()"
            (closed)="live.closeInvitation()"
          />
        }
        @for (challenge of challenges(); track challenge.id) {
          <app-challenge-notice
            [challenge]="challenge"
            (closed)="battles.closeNotice(challenge.id)"
          />
        }
        @for (reply of replies(); track reply.id) {
          <app-friend-answer [notice]="reply.notice" (closed)="battles.closeAnswer(reply.id)" />
        }
        @for (trade of live.cancelled(); track trade.id) {
          <app-trade-cancelled [friend]="trade.friend" (closed)="live.closeCancelled(trade.id)" />
        }
        @for (notice of answers(); track notice.id) {
          <app-friend-answer [notice]="notice" (closed)="store.closeAnswer(notice.id)" />
        }
      </div>
    }
    <!-- After what an admin did, and never over a battle or a trade -->
    <app-daily-gift [busy]="!!store.showing() || battles.inside() || live.inside()" />
    <!-- Over the page, which waits under it as it was -->
    <!-- One at a time: a trade accepted while the end of a battle is on screen waits for it -->
    @defer (when live.inside(); prefetch on idle) {
      @if (live.inside() && !fighting()) {
        <app-live-trade />
      }
    }
    @defer (when battles.inside()) {
      @if (fighting()) {
        <!-- Another one may begin while the end of the last one is on screen -->
        @for (room of [battles.waiting()?.room]; track room) {
          <app-friend-battle />
        }
      }
    }
    @defer (when battles.accepting()) {
      @if (battles.accepting(); as challenge) {
        <app-accept-challenge [challenge]="challenge" (closed)="battles.dropDraft()" />
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AcceptChallengeComponent,
    ChallengeNoticeComponent,
    DailyGiftComponent,
    FriendBattleComponent,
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
  protected readonly battles = inject(FriendBattleStore);
  /** The animation of a trade that has just ended goes before a battle */
  protected readonly fighting = computed(() => this.battles.inside() && !this.live.traded());
  /** A battle against a friend is not interrupted: these wait for it to be closed */
  protected readonly invitation = computed(() =>
    this.battles.inside() ? null : this.live.invitation(),
  );
  protected readonly challenges = computed(() =>
    this.battles.inside() ? [] : this.battles.notices(),
  );
  /** What friends answered to the challenges, told as the other answers */
  protected readonly replies = computed(() =>
    this.battles.answers().map(({ id, friend, accepted }) => {
      const notice: AnswerNotice = {
        kind: accepted ? 'CHALLENGE_ACCEPTED' : 'CHALLENGE_REJECTED',
        friendId: friend.id,
        username: friend.username,
        trainerSprite: friend.trainerSprite,
      };
      return { id, notice };
    }),
  );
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
