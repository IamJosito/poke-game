import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, firstValueFrom, map } from 'rxjs';
import { GameActivity } from '../../Minigames/game-activity';
import { FriendActivity } from '../../models/friend.model';
import { FriendService } from '../../services/friend.service';
import { FriendBattleStore } from '../../store/friend-battle.store';

/** The first part of an address: `/battle?mode=story` is `battle` */
const sectionOf = (url: string) => url.split(/[/?#]/)[1] ?? '';

/**
 * What the player is doing, by the screen they have open, and telling the server for their friends
 * to see it.
 */
@Injectable({ providedIn: 'root' })
export class PlayerActivity {
  private readonly service = inject(FriendService);
  private readonly game = inject(GameActivity);
  private readonly battles = inject(FriendBattleStore);
  private readonly router = inject(Router);

  private readonly section = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(({ urlAfterRedirects }) => sectionOf(urlAfterRedirects)),
    ),
    { initialValue: sectionOf(this.router.url) },
  );

  /** `null` in any other screen */
  readonly current = computed((): FriendActivity | null => {
    // The battle against a friend goes over any page
    if (this.battles.inside() || this.section() === 'battle') {
      return 'battle';
    }
    // The name the server has for being around the battles without fighting yet
    return ['battles', 'leaders', 'minigames'].includes(this.section())
      ? 'story'
      : this.game.arcade();
  });

  private sending = false;
  private outdated = false;

  /**
   * Tells the server the activity of this moment. One at a time, so an older one never arrives the
   * last. When it cannot be, the next change or the next time the stream opens tells it again.
   */
  async tell(): Promise<void> {
    this.outdated = true;
    if (this.sending) {
      return;
    }
    this.sending = true;
    while (this.outdated) {
      this.outdated = false;
      try {
        await firstValueFrom(this.service.tellActivity(this.current()));
      } catch {
        // Friends see the last one meanwhile
      }
    }
    this.sending = false;
  }
}
