import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { SoundService } from '../../sound/sound.service';
import { NoticeStore } from '../../store/notice.store';
import { FriendAnswerComponent } from './FriendAnswer/friend-answer';
import { GiftNoticeComponent } from './GiftNotice/gift-notice';
import { ResetNoticeComponent } from './ResetNotice/reset-notice';

/** How many answers of friends are on screen at once; the rest wait for their turn */
const MAX_ANSWERS = 3;

/**
 * What an admin did to the account and what friends answered, as soon as it happens and never over
 * a minigame. Mounted once, by the app, out of the initial bundle: it opens the stream of notices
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
    @if (answers().length) {
      <!-- A popover, so it is seen over the friends and any other dialog -->
      <div
        #popover
        popover="manual"
        role="status"
        class="pg-text pointer-events-none fixed inset-x-3 bottom-auto top-[calc(env(safe-area-inset-top)+71px)] m-0 flex h-auto w-auto flex-col gap-3 overflow-visible border-0 bg-transparent p-0 md:left-auto md:right-6 md:top-[78px] md:w-[360px]"
      >
        @for (notice of answers(); track notice.id) {
          <app-friend-answer [notice]="notice" (closed)="store.closeAnswer(notice.id)" />
        }
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FriendAnswerComponent, GiftNoticeComponent, ResetNoticeComponent],
})
export class NoticesComponent {
  protected readonly store = inject(NoticeStore);
  protected readonly answers = computed(() => this.store.answers().slice(0, MAX_ANSWERS));
  private readonly sound = inject(SoundService);
  /** The latest answer that has sounded */
  private heard = 0;
  private readonly popover = viewChild<ElementRef<HTMLElement>>('popover');

  constructor() {
    // Once for all the ones that come together
    effect(() => {
      const latest = Math.max(0, ...this.answers().map(({ id }) => id));
      if (latest > this.heard) {
        this.heard = latest;
        this.sound.play('friendNotice');
      }
    });
    // Shown again with each answer, so it goes over a dialog opened since the one before.
    // `showPopover` is missing in the test DOM
    afterRenderEffect(() => {
      this.answers();
      const popover = this.popover()?.nativeElement;
      popover?.hidePopover?.();
      popover?.showPopover?.();
    });
  }
}
