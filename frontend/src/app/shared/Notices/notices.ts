import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NoticeStore } from '../../store/notice.store';
import { GiftNoticeComponent } from './GiftNotice/gift-notice';
import { ResetNoticeComponent } from './ResetNotice/reset-notice';

/**
 * What an admin did to the account, as soon as it happens and never over a minigame. Mounted once,
 * by the app, out of the initial bundle: it opens the stream of notices while there is a session.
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
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GiftNoticeComponent, ResetNoticeComponent],
})
export class NoticesComponent {
  protected readonly store = inject(NoticeStore);
}
