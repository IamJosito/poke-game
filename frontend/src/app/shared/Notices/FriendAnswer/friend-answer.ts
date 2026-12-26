import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
} from '@angular/core';
import { TranslationKey } from '../../../i18n/translations';
import { Friend } from '../../../models/friend.model';
import { AnswerKind, ChallengeAnswerKind, Notice } from '../../../models/notice.model';
import { FriendStore } from '../../../store/friend.store';
import { FriendAvatarComponent } from '../../Friends/friend-avatar';
import { SpeciesNames } from '../../Friends/Trades/trade-names';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { TOAST_DURATION_MS } from '../../Toast/toast.service';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';

const TEXTS: Record<AnswerKind | ChallengeAnswerKind, TranslationKey> = {
  TRADE_ACCEPTED: 'friends.tradeAccepted',
  TRADE_REJECTED: 'friends.tradeRejected',
  GIFT_ACCEPTED: 'friends.giftAccepted',
  GIFT_REJECTED: 'friends.giftRejected',
  CHALLENGE_ACCEPTED: 'friends.challengeAccepted',
  CHALLENGE_REJECTED: 'friends.challengeRejected',
};

/** What is told of an answer: that to a challenge is not kept as a notice */
export type AnswerNotice = Omit<Notice, 'id' | 'createdAt' | 'kind'> & {
  kind: Notice['kind'] | ChallengeAnswerKind;
};

/** What a friend answered to a trade, a gift or a challenge: green when they accepted, red when not */
@Component({
  selector: 'app-friend-answer',
  template: `
    <div
      class="pg-toast pointer-events-auto"
      [class.pg-gr]="accepted()"
      [class.pg-rd]="!accepted()"
      style="padding: 12px"
      [attr.data-answer]="notice().kind"
    >
      <app-friend-avatar [friend]="friend()" [size]="46" ring="var(--card)" />
      <p class="min-w-0 flex-1 break-words text-base leading-[1.3]">
        <b>{{ friend().username }}</b> {{ text() | translate: params() }}
      </p>
      <button
        type="button"
        class="pg-icb max-md:!h-11 max-md:!w-11"
        style="background: #fff; color: var(--ink); border-color: var(--ctrl)"
        [attr.aria-label]="'common.close' | translate"
        (click)="closed.emit()"
        data-close-answer
      >
        <app-pg-icon name="close" [size]="20" />
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FriendAvatarComponent, PgIconComponent, TranslatePipe],
  host: { class: 'block' },
})
export class FriendAnswerComponent {
  private readonly friends = inject(FriendStore).friends;
  private readonly names = inject(SpeciesNames);

  readonly notice = input.required<AnswerNotice>();
  readonly closed = output<void>();

  protected readonly accepted = computed(() => this.notice().kind.endsWith('ACCEPTED'));
  /** As they are now or, when they are not a friend any more, as they were */
  protected readonly friend = computed((): Friend => {
    const { friendId, username, trainerSprite } = this.notice();
    return (
      this.friends().find(({ id }) => id === friendId) ?? {
        id: friendId ?? 0,
        username: username ?? '',
        trainerSprite: trainerSprite ?? null,
        online: false,
        level: 1,
      }
    );
  });
  protected readonly text = computed((): TranslationKey => {
    const { kind, evolvedTo } = this.notice();
    return evolvedTo
      ? 'friends.tradeAcceptedEvolved'
      : TEXTS[kind as AnswerKind | ChallengeAnswerKind];
  });
  protected readonly params = computed(() => ({
    pokemon: this.names.of(this.notice().pokemonId ?? 0),
    evolution: this.names.of(this.notice().evolvedTo ?? 0),
  }));

  constructor() {
    const timer = setTimeout(() => this.closed.emit(), TOAST_DURATION_MS);
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  }
}
