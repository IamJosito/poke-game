import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
} from '@angular/core';
import { Challenge } from '../../../models/friend-battle.model';
import { FriendBattleStore } from '../../../store/friend-battle.store';
import { ChallengeButtonsComponent } from '../../Friends/Challenges/challenge-buttons';
import { FriendAvatarComponent } from '../../Friends/friend-avatar';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';

/** A friend challenges to a battle. It goes in a while, and the challenge stays among the requests */
@Component({
  selector: 'app-challenge-notice',
  template: `
    <div
      class="pg-toast pointer-events-auto !flex-col !items-stretch !gap-2.5"
      style="padding: 12px; box-shadow: 0 0 0 3px var(--gold), 0 10px 24px rgba(0, 0, 0, 0.4)"
      data-testid="challenge-notice"
    >
      <div class="flex items-center gap-3">
        <app-friend-avatar [friend]="challenge().from" [size]="46" ring="var(--card)" />
        <p class="min-w-0 flex-1 break-words text-base leading-[1.3]" role="alert">
          <b>{{ challenge().from.username }}</b>
          {{
            (challenge().mode === 'even' ? 'friends.challengedEven' : 'friends.challengedNormal')
              | translate
          }}
        </p>
        <button
          type="button"
          class="pg-icb self-start max-md:!h-11 max-md:!w-11"
          style="background: #fff; color: var(--ink); border-color: var(--ctrl)"
          [attr.aria-label]="'common.close' | translate"
          (click)="closed.emit()"
          data-close-challenge
        >
          <app-pg-icon name="close" [size]="20" />
        </button>
      </div>
      @if (error(); as key) {
        <p class="text-[13px] font-bold" style="color: #a81c32" role="alert">
          {{ key | translate }}
        </p>
      }
      <app-challenge-buttons [challenge]="challenge()" [wide]="true" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChallengeButtonsComponent, FriendAvatarComponent, PgIconComponent, TranslatePipe],
  host: { class: 'block' },
})
export class ChallengeNoticeComponent {
  private readonly store = inject(FriendBattleStore);
  readonly challenge = input.required<Challenge>();
  /** Out of sight, without answering */
  readonly closed = output<void>();

  protected readonly error = computed(() => {
    const error = this.store.error();
    return error?.id === this.challenge().id ? error.key : null;
  });

  constructor() {
    let timer: ReturnType<typeof setTimeout> | undefined;
    afterNextRender(() => {
      timer = setTimeout(() => this.closed.emit(), this.challenge().noticeMs);
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  }
}
