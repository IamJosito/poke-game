import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FriendBattleStore } from '../../store/friend-battle.store';
import { FriendStore } from '../../store/friend.store';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { FriendsPanelComponent } from './friends-panel';

/** The round button of the title bar that opens the friends, with how many requests wait */
@Component({
  selector: 'app-friends-button',
  template: `
    <button
      type="button"
      class="pg-icb max-md:!h-11 max-md:!w-11"
      aria-haspopup="dialog"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="label() | translate: { count: pending() }"
      (click)="open.set(true)"
      data-testid="friends-button"
    >
      <app-pg-icon name="team" [size]="20" />
      @if (pending()) {
        <span class="pg-dot" data-testid="friends-badge">{{ pending() }}</span>
      }
    </button>
    <!-- Loaded when first opened, so it does not weigh on every page -->
    @if (open()) {
      @defer (on immediate) {
        <app-friends-panel (closed)="open.set(false)" />
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FriendsPanelComponent, PgIconComponent, TranslatePipe],
  // A box of its own, so the panel is not one more thing in the title bar that moves the button
  host: { class: 'flex shrink-0' },
})
export class FriendsButtonComponent {
  protected readonly pending = inject(FriendStore).pending;
  protected readonly open = signal(false);
  protected readonly label = computed(() => {
    const pending = this.pending();
    return pending === 0
      ? 'friends.title'
      : pending === 1
        ? 'friends.pendingOne'
        : 'friends.pendingMany';
  });

  constructor() {
    // Back from editing the teams: the challenge goes on where it was
    const battles = inject(FriendBattleStore);
    effect(() => {
      if (battles.returned()) {
        untracked(() => {
          battles.takeReturn();
          this.open.set(true);
        });
      }
    });
  }
}
