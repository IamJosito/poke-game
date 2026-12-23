import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslationKey } from '../../i18n/translations';
import { Friend } from '../../models/friend.model';
import { FriendStore, InboxItem } from '../../store/friend.store';
import { FriendBattleStore } from '../../store/friend-battle.store';
import { LiveTradeStore } from '../../store/live-trade.store';
import { ConfirmDialogComponent } from '../ConfirmDialog/confirm-dialog';
import { pagePoint, pageRect } from '../page-zoom';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { FriendAvatarComponent } from './friend-avatar';
import { FriendHistoryComponent } from './friend-history';
import { friendMenuTop } from './friend-menu-place';
import { ChallengeButtonsComponent } from './Challenges/challenge-buttons';
import { ChallengeDialogComponent } from './Challenges/challenge-dialog';
import { OfferCardComponent } from './offer-card';
import { AcceptDialogComponent } from './Trades/accept-dialog';
import { GiftDialogComponent } from './Trades/gift-dialog';
import { TradeAnimationComponent, TradeScene } from './Trades/trade-animation';
import { TradeDialogComponent } from './Trades/trade-dialog';

/** The line under the field to add someone */
type AddMessage = { key: TranslationKey; name: string; error: boolean };

/** Keys that move inside the menu, and how far */
const STEPS: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 };

/**
 * The friends, over the page and at its right: adding someone, who is online, the menu of each one
 * and what waits for an answer, with the dialogs to trade with them. On wide screens it leaves the title bar in sight.
 */
@Component({
  selector: 'app-friends-panel',
  templateUrl: './friends-panel.html',
  styleUrl: './friends-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AcceptDialogComponent,
    ChallengeButtonsComponent,
    ChallengeDialogComponent,
    ConfirmDialogComponent,
    FriendAvatarComponent,
    FriendHistoryComponent,
    GiftDialogComponent,
    OfferCardComponent,
    PgIconComponent,
    RouterLink,
    TradeAnimationComponent,
    TradeDialogComponent,
    TranslatePipe,
  ],
})
export class FriendsPanelComponent {
  protected readonly store = inject(FriendStore);
  protected readonly battles = inject(FriendBattleStore);
  private readonly live = inject(LiveTradeStore);
  private readonly injector = inject(Injector);

  /** The panel has been dismissed, so the parent can remove it */
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly menu = viewChild<ElementRef<HTMLElement>>('menu');

  /** A dialog over it has to open after it, or it could not be pressed */
  protected readonly shown = signal(false);
  protected readonly tab = signal<'friends' | 'requests'>('friends');
  protected readonly adding = signal(false);
  protected readonly outcome = signal<AddMessage | null>(null);
  protected readonly message = computed(
    (): AddMessage | null =>
      this.outcome() ??
      (this.store.full() ? { key: 'friends.limitReached', name: '', error: true } : null),
  );

  protected readonly sections = computed(
    (): { id: string; label: TranslationKey; friends: Friend[] }[] =>
      [
        { id: 'online', label: 'friends.onlineCount' as const, friends: this.store.online() },
        { id: 'offline', label: 'friends.offlineCount' as const, friends: this.store.offline() },
      ].filter(({ friends }) => friends.length),
  );

  private readonly menuId = signal<number | null>(null);
  private readonly removingId = signal<number | null>(null);
  protected readonly historyId = signal<number | null>(null);
  /** Who has the menu open; nobody once they are not a friend any more */
  protected readonly menuOf = computed(() => this.find(this.menuId()));
  protected readonly removing = computed(() => this.find(this.removingId()));
  /** Whose battles are on screen */
  protected readonly remembering = computed(() => this.find(this.historyId()));
  protected readonly menuTop = signal(0);

  private readonly sendingTo = signal<{ kind: 'trade' | 'gift'; friendId: number } | null>(null);
  /** The dialog to send something, while they are still a friend */
  protected readonly sending = computed(() => {
    const open = this.sendingTo();
    const friend = this.find(open?.friendId ?? null);
    return open && friend ? { kind: open.kind, friend } : null;
  });
  protected readonly acceptingId = signal<number | null>(null);
  /** The trade being accepted, until it is cancelled or answered in another browser */
  protected readonly accepting = computed(
    () => this.store.trades().find(({ id }) => id === this.acceptingId()) ?? null,
  );
  protected readonly scene = signal<TradeScene | null>(null);
  /** Only the dialog on it is on screen */
  protected readonly away = computed(
    () =>
      !!(
        this.removing() ||
        this.remembering() ||
        this.sending() ||
        this.accepting() ||
        this.scene() ||
        this.battles.challenging() ||
        this.battles.accepting()
      ),
  );

  constructor() {
    this.store.clearAnswerError();
    // Back from editing the teams to challenge someone: the menu that opened the dialog is there again
    this.menuId.set(this.battles.challenging()?.id ?? null);
    void this.store.load();
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => {
      this.dialog().nativeElement.showModal?.();
      this.shown.set(true);
    });
    // Next to the row of its friend, which moves when someone comes online or goes offline
    afterRenderEffect(() => {
      this.sections();
      const menu = this.menu()?.nativeElement;
      const row = this.row(this.menuOf()?.id);
      if (menu && row) {
        this.menuTop.set(
          friendMenuTop(
            pageRect(row),
            pageRect(menu).height,
            pageRect(this.dialog().nativeElement),
          ),
        );
      }
    });
  }

  protected close(): void {
    this.closed.emit();
  }

  /** Escape: only the menu while it is open, wherever the focus is; the parent removes the panel */
  protected onEscape(event: Event): void {
    event.preventDefault();
    if (this.menuOf()) {
      this.closeMenu();
    } else {
      this.close();
    }
  }

  /** A click out of the panel closes it; one inside, but out of the menu, closes the menu */
  protected onClick(event: MouseEvent): void {
    const target = event.target as Element;
    if (target === this.dialog().nativeElement) {
      const { x, y } = pagePoint(event);
      const { left, top } = pageRect(target);
      if (x < left || y < top) {
        this.close();
        return;
      }
    }
    if (!target.closest('[data-friend-menu], [data-friend]')) {
      this.menuId.set(null);
    }
  }

  protected show(tab: 'friends' | 'requests'): void {
    this.menuId.set(null);
    this.tab.set(tab);
  }

  protected async add(event: Event, field: HTMLInputElement): Promise<void> {
    event.preventDefault();
    const username = field.value.trim();
    if (!username || this.adding()) {
      field.focus();
      return;
    }
    this.adding.set(true);
    const outcome = await this.store.add(username);
    this.adding.set(false);
    if (outcome.kind === 'error') {
      this.outcome.set({ key: outcome.key, name: '', error: true });
      return;
    }
    field.value = '';
    this.outcome.set({
      key: outcome.kind === 'requested' ? 'friends.requestSent' : 'friends.nowFriends',
      name: outcome.username,
      error: false,
    });
  }

  /** What was said about the last name is old news once another one is written */
  protected typing(): void {
    this.outcome.set(null);
  }

  protected toggleMenu(friend: Friend): void {
    if (this.menuId() === friend.id) {
      this.menuId.set(null);
      return;
    }
    this.menuId.set(friend.id);
    this.focusOption(0);
  }

  protected onScroll(): void {
    this.menuId.set(null);
  }

  /** The arrows go through the options; Escape closes the menu and not the panel */
  protected onMenuKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.onEscape(event);
      return;
    }
    const step = STEPS[event.key];
    if (step) {
      event.preventDefault();
      const options = this.options();
      const index = options.indexOf(event.target as HTMLElement);
      options[(index + step + options.length) % options.length].focus();
    }
  }

  protected errorOf(kind: InboxItem['kind'], id: number): TranslationKey | null {
    const error = this.store.answerError();
    return error?.kind === kind && error.id === id ? error.key : null;
  }

  protected open(kind: 'trade' | 'gift', friend: Friend): void {
    this.sendingTo.set({ kind, friendId: friend.id });
  }

  /** A trade in person: the friend has a minute to answer, and meanwhile nothing changes here */
  protected async invite(friend: Friend): Promise<void> {
    if (!friend.online) {
      return;
    }
    this.closeMenu();
    const error = await this.live.invite(friend.id);
    this.outcome.set({
      key: error ?? 'friends.liveInvited',
      name: friend.username,
      error: error !== null,
    });
  }

  protected challenge(friend: Friend): void {
    if (friend.online) {
      this.battles.startChallenge(friend.id);
    }
  }

  protected keepChallenge(): void {
    this.battles.dropDraft();
    this.focusOption(1);
  }

  protected challengeSent(friend: Friend): void {
    this.battles.dropDraft();
    this.closeMenu();
    this.outcome.set({ key: 'friends.challengeSent', name: friend.username, error: false });
  }

  /** Nothing was sent: back to the menu, on the option that opened the dialog */
  protected backToMenu(kind: 'trade' | 'gift'): void {
    this.sendingTo.set(null);
    this.focusOption(kind === 'trade' ? 3 : 4);
  }

  /** Back to the list */
  protected offerSent(): void {
    this.sendingTo.set(null);
    this.closeMenu();
  }

  protected showTrade(scene: TradeScene): void {
    this.scene.set(scene);
    this.acceptingId.set(null);
  }

  /** Back to the menu, on the option that opened it */
  protected closeHistory(): void {
    this.historyId.set(null);
    this.focusOption(5);
  }

  protected askToRemove(friend: Friend): void {
    this.removingId.set(friend.id);
  }

  /** Back to the menu, on the option that asked */
  protected keepFriend(): void {
    this.removingId.set(null);
    this.focusOption(-1);
  }

  protected async remove(friend: Friend): Promise<void> {
    this.removingId.set(null);
    this.menuId.set(null);
    const removed = await this.store.remove(friend.id);
    this.outcome.set(removed ? null : { key: 'friends.failed', name: '', error: true });
  }

  /** The focus goes back to the row of the menu */
  private closeMenu(): void {
    const row = this.row(this.menuId());
    this.menuId.set(null);
    row?.focus();
  }

  /** Once the menu is on screen; -1 is the last option */
  private focusOption(index: number): void {
    afterNextRender(() => this.options().at(index)?.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }

  private find(id: number | null): Friend | null {
    return this.store.friends().find((friend) => friend.id === id) ?? null;
  }

  private row(id: number | null | undefined): HTMLElement | null {
    return this.dialog().nativeElement.querySelector(`[data-friend="${id}"]`);
  }

  private options(): HTMLElement[] {
    return [
      ...(this.menu()?.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []),
    ];
  }
}
