import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';

export const FRIEND_LIST_VIEW_KEY = 'pokegame.friendList';

type FriendListView = { folded: string[]; hideOffline: boolean };

/** How the player left the list of friends: the folded groups and whether it hides who is offline. */
@Injectable({ providedIn: 'root' })
export class FriendListViewService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly view = this.read();

  private readonly foldedKeys = signal<ReadonlySet<string>>(new Set(this.view.folded));
  private readonly hiding = signal(this.view.hideOffline);
  readonly folded = this.foldedKeys.asReadonly();
  readonly hideOffline = this.hiding.asReadonly();

  /** Folds or unfolds these groups; the others stay as they are */
  fold(keys: readonly string[], folded: boolean): void {
    const all = new Set(this.foldedKeys());
    keys.forEach((key) => (folded ? all.add(key) : all.delete(key)));
    this.foldedKeys.set(all);
    this.keep();
  }

  toggleOffline(): void {
    this.hiding.update((hiding) => !hiding);
    this.keep();
  }

  private keep(): void {
    if (this.isBrowser) {
      const view: FriendListView = { folded: [...this.folded()], hideOffline: this.hideOffline() };
      localStorage.setItem(FRIEND_LIST_VIEW_KEY, JSON.stringify(view));
    }
  }

  private read(): FriendListView {
    let stored: Partial<FriendListView> | null = null;
    if (this.isBrowser) {
      try {
        stored = JSON.parse(localStorage.getItem(FRIEND_LIST_VIEW_KEY) ?? 'null');
      } catch {
        // A broken value is forgotten
      }
    }
    return {
      folded: Array.isArray(stored?.folded) ? stored.folded : [],
      hideOffline: stored?.hideOffline === true,
    };
  }
}
