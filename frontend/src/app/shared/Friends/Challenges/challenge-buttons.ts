import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Challenge } from '../../../models/friend-battle.model';
import { CaptureStore } from '../../../store/capture.store';
import { FriendBattleStore } from '../../../store/friend-battle.store';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';

/**
 * Declines or accepts a challenge, in its notice (`wide`) and among the requests. A normal one is
 * accepted at once, unless there is no team to fight with; an even one asks for the team first.
 */
@Component({
  selector: 'app-challenge-buttons',
  template: `
    <button
      type="button"
      class="pg-btn pg-lt"
      [class]="shape()"
      [disabled]="store.answering()"
      (click)="store.reject(challenge().id)"
      data-reject-challenge
    >
      {{ 'friends.reject' | translate }}
    </button>
    <button
      type="button"
      class="pg-btn"
      [class]="shape()"
      [disabled]="store.answering() || noTeam()"
      (click)="accept()"
      data-accept-challenge
    >
      {{ (noTeam() ? 'friends.noTeam' : 'friends.accept') | translate }}
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'flex items-center gap-2.5', '[class.justify-end]': '!wide()' },
})
export class ChallengeButtonsComponent {
  protected readonly store = inject(FriendBattleStore);
  private readonly captures = inject(CaptureStore);

  readonly challenge = input.required<Challenge>();
  readonly wide = input(false);

  protected readonly shape = computed(() =>
    this.wide() ? 'min-h-11 flex-1' : 'pg-s max-md:!min-h-11',
  );
  protected readonly noTeam = computed(
    () =>
      this.challenge().mode === 'normal' &&
      // Empty until they are loaded. Without any at all, the server says no
      this.captures.copies().length > 0 &&
      this.captures.copies().every(({ teamSlot }) => teamSlot === null),
  );

  constructor() {
    this.captures.loadCopies();
  }

  protected accept(): void {
    const { id, mode } = this.challenge();
    if (mode === 'even') {
      this.store.closeNotice(id);
      this.store.startAccepting(id);
    } else {
      void this.store.accept(id);
    }
  }
}
