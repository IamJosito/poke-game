import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslationKey } from '../../i18n/translations';
import { Friend, FriendGroup } from '../../models/friend.model';
import { LanguageService } from '../../services/language.service';
import { FriendStore, InboxItem } from '../../store/friend.store';
import { FriendBattleStore } from '../../store/friend-battle.store';
import { LiveTradeStore } from '../../store/live-trade.store';
import { ConfirmDialogComponent } from '../ConfirmDialog/confirm-dialog';
import { pagePoint, pageRect } from '../page-zoom';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { TooltipDirective } from '../Tooltip/tooltip';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { FriendAvatarComponent } from './friend-avatar';
import { FriendDrag } from './friend-drag';
import { GENERAL, groupKey, GroupSection, groupSections } from './friend-groups';
import { FriendHistoryComponent } from './friend-history';
import { FriendListViewService } from './friend-list-view.service';
import { friendMenuTop } from './friend-menu-place';
import { friendStatus } from './friend-status';
import { ChallengeButtonsComponent } from './Challenges/challenge-buttons';
import { ChallengeDialogComponent } from './Challenges/challenge-dialog';
import { OfferCardComponent } from './offer-card';
import { AcceptDialogComponent } from './Trades/accept-dialog';
import { GiftDialogComponent } from './Trades/gift-dialog';
import { TradeAnimationComponent, TradeScene } from './Trades/trade-animation';
import { TradeDialogComponent } from './Trades/trade-dialog';

/** The line under the field */
type Message = { key: TranslationKey; name?: string; group?: string; error?: boolean };

/** What the field of the panel does */
type Tool = 'search' | 'add' | 'create' | 'rename';

const MAX_USERNAME = 30;
/** As in the server, which has the last word */
const MAX_GROUP_NAME = 20;

const TOOLS: Record<
  Tool,
  {
    label: TranslationKey;
    field: TranslationKey;
    maxLength: number;
    /** On its button; without one it works while writing */
    action: TranslationKey | null;
  }
> = {
  search: {
    label: 'friends.searchFriend',
    field: 'friends.friendName',
    maxLength: MAX_USERNAME,
    action: null,
  },
  add: {
    label: 'friends.addFriend',
    field: 'friends.username',
    maxLength: MAX_USERNAME,
    action: 'friends.add',
  },
  create: {
    label: 'friends.createGroup',
    field: 'friends.groupName',
    maxLength: MAX_GROUP_NAME,
    action: 'friends.create',
  },
  rename: {
    label: 'friends.renameGroup',
    field: 'friends.newName',
    maxLength: MAX_GROUP_NAME,
    action: 'friends.save',
  },
};

/** The menu on screen: of the list, of a group or of a friend, or what one of these two opens */
type Menu = { kind: 'list' } | { kind: 'group' | 'pick' | 'friend' | 'move'; id: number };

/** Someone who was out of the group when its «Add friends» opened, and where they were */
type Pick = { friend: Friend; from: FriendGroup | null; inGroup: boolean };

/** The place of «Move to a group» in the menu of a friend */
const MOVE_OPTION = 6;

/** How often «5 min ago» is counted again while the panel is open */
const CLOCK_MS = 60_000;

/** Keys that move inside the menu, and how far */
const STEPS: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 };

/**
 * The friends, over the page and at its right: their groups, the menu of each one and what waits
 * for an answer, with the dialogs to trade with them. On wide screens it leaves the title bar and
 * the menu of the app in sight.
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
    NgTemplateOutlet,
    OfferCardComponent,
    PgIconComponent,
    RouterLink,
    TooltipDirective,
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
  private readonly destroyRef = inject(DestroyRef);
  private readonly language = inject(LanguageService);
  protected readonly view = inject(FriendListViewService);
  protected readonly TOOLS = TOOLS;

  /** The panel has been dismissed, so the parent can remove it */
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly menuBox = viewChild<ElementRef<HTMLElement>>('menuBox');

  /** A dialog over it has to open after it, or it could not be pressed */
  protected readonly shown = signal(false);
  protected readonly tab = signal<'friends' | 'requests'>('friends');
  protected readonly tool = signal<Tool>('search');
  protected readonly text = signal('');
  private readonly sendingText = signal(false);
  private readonly renamingId = signal<number | null>(null);
  protected readonly outcome = signal<Message | null>(null);
  /** Nobody else can be added */
  protected readonly noRoom = computed(() => this.tool() === 'add' && this.store.full());
  protected readonly message = computed(
    (): Message | null =>
      this.outcome() ?? (this.noRoom() ? { key: 'friends.limitReached', error: true } : null),
  );

  protected readonly search = computed(() => (this.tool() === 'search' ? this.text().trim() : ''));
  protected readonly sections = computed(() =>
    groupSections(this.store.friends(), this.store.groups(), {
      search: this.search(),
      folded: this.view.folded(),
      hideOffline: this.view.hideOffline(),
    }),
  );

  protected readonly drag = new FriendDrag({
    panel: () => this.dialog().nativeElement,
    list: () => this.list().nativeElement,
    dropped: (friendId, key) => {
      const friend = this.find(friendId);
      if (friend) {
        void this.move(friend, key);
      }
    },
  });
  /** What follows the pointer, inside the panel */
  protected readonly lifted = computed(() => {
    const at = this.drag.at();
    const friend = this.find(at?.friendId ?? null);
    return at && friend
      ? { friend, left: Math.max(4, Math.min(at.x - 40, 84)), top: at.y - 30 }
      : null;
  });
  /** The group where the friend would go, which is not the one they are in */
  protected readonly goingTo = computed(() => {
    const over = this.drag.at()?.over ?? null;
    const lifted = this.lifted();
    return lifted && over !== this.keyOf(lifted.friend) ? over : null;
  });

  private readonly opened = signal<Menu | null>(null);
  /** None once its friend or its group are gone */
  protected readonly menu = computed((): Menu | null => {
    const menu = this.opened();
    if (!menu || menu.kind === 'list') {
      return menu;
    }
    const about =
      menu.kind === 'group' || menu.kind === 'pick' ? this.findGroup(menu.id) : this.find(menu.id);
    return about && menu;
  });
  protected readonly menuGroup = computed(() => {
    const menu = this.menu();
    return menu?.kind === 'group' || menu?.kind === 'pick' ? this.findGroup(menu.id) : null;
  });
  private readonly deletingId = signal<number | null>(null);
  protected readonly deleting = computed(() => this.findGroup(this.deletingId()));

  /** Who was out of the group when «Add friends» opened: they stay there to be taken out again */
  private readonly pool = signal<{ id: number; groupId: number | null }[]>([]);
  protected readonly picks = computed((): Pick[] => {
    const group = this.menuGroup();
    return this.pool().flatMap(({ id, groupId }) => {
      const friend = this.find(id);
      return friend
        ? [{ friend, from: this.findGroup(groupId), inGroup: friend.groupId === group?.id }]
        : [];
    });
  });
  /** Where a friend can go, «General» the last */
  protected readonly targets = computed(() => {
    const friend = this.menuOf();
    const current = friend && this.keyOf(friend);
    return [...this.store.groups(), null].map((group) => {
      const key = groupKey(group?.id);
      return { key, group, current: key === current };
    });
  });

  /** To say how long ago each friend was connected */
  private readonly now = signal(Date.now());

  private readonly removingId = signal<number | null>(null);
  protected readonly historyId = signal<number | null>(null);
  /** Who has the menu open; nobody once they are not a friend any more */
  protected readonly menuOf = computed(() => {
    const menu = this.menu();
    return menu?.kind === 'friend' || menu?.kind === 'move' ? this.find(menu.id) : null;
  });
  protected readonly removing = computed(() => this.find(this.removingId()));
  /** Whose battles are on screen */
  protected readonly remembering = computed(() => this.find(this.historyId()));
  protected readonly menuTop = signal(8);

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
    const challenged = this.battles.challenging();
    this.opened.set(challenged && { kind: 'friend', id: challenged.id });
    void this.store.load();
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => {
      this.dialog().nativeElement.showModal?.();
      this.shown.set(true);
      const clock = setInterval(() => this.now.set(Date.now()), CLOCK_MS);
      this.destroyRef.onDestroy(() => clearInterval(clock));
    });
    // Whoever has just left did it after the last time it was counted
    effect(() => {
      this.store.friends();
      this.now.set(Date.now());
    });
    // Next to the row of its friend, which moves when someone comes online or goes offline. The one
    // to add friends to a group stays where it opened: each friend it moves would push it
    afterRenderEffect(() => {
      const box = this.menuBox()?.nativeElement;
      const menu = this.menu();
      if (menu?.kind !== 'pick') {
        this.sections();
      }
      const anchor = this.anchor(menu);
      if (box && anchor) {
        this.menuTop.set(
          friendMenuTop(
            pageRect(anchor),
            pageRect(box).height,
            pageRect(this.dialog().nativeElement),
          ),
        );
      }
    });
    this.destroyRef.onDestroy(() => this.drag.stop());
  }

  /** The line under the name of a friend */
  protected status(friend: Friend): string {
    return friendStatus(friend, this.now(), (key, params) => this.language.translate(key, params));
  }

  protected close(): void {
    this.closed.emit();
  }

  /**
   * Escape: only the drag or the menu while there is one, wherever the focus is; the parent removes
   * the panel
   */
  protected onEscape(event: Event): void {
    event.preventDefault();
    if (this.drag.at()) {
      this.drag.stop();
    } else if (this.menu()) {
      this.closeMenu();
    } else {
      this.close();
    }
  }

  /** A click out of the panel closes it */
  protected onClick(event: MouseEvent): void {
    const target = event.target as Element;
    if (target === this.dialog().nativeElement) {
      const { x, y } = pagePoint(event);
      const { left, top } = pageRect(target);
      if (x < left || y < top) {
        this.close();
      }
    }
  }

  protected show(tab: 'friends' | 'requests'): void {
    this.opened.set(null);
    this.tab.set(tab);
  }

  /** Changes what the field does. No more groups can be made once there is no room for them */
  protected use(tool: Tool): void {
    if (tool === 'create' && this.store.groupsFull()) {
      return;
    }
    this.tool.set(tool);
    this.text.set('');
    this.outcome.set(null);
    this.opened.set(null);
  }

  protected async submit(event: Event, field: HTMLInputElement): Promise<void> {
    event.preventDefault();
    const tool = this.tool();
    const name = this.text().trim();
    if (tool === 'search' || this.sendingText()) {
      return;
    }
    if (!name) {
      field.focus();
      return;
    }
    this.sendingText.set(true);
    const outcome = await (tool === 'add'
      ? this.add(name)
      : tool === 'create'
        ? this.create(name)
        : this.rename(name));
    this.sendingText.set(false);
    // Another thing is being done with the field by now
    if (this.tool() !== tool) {
      return;
    }
    if (!outcome || outcome.done) {
      this.text.set('');
    }
    this.outcome.set(outcome?.message ?? null);
    if (!outcome) {
      this.tool.set('search');
    }
  }

  private async add(username: string): Promise<{ done: boolean; message: Message }> {
    const outcome = await this.store.add(username);
    return outcome.kind === 'error'
      ? { done: false, message: { key: outcome.key, error: true } }
      : {
          done: true,
          message: {
            key: outcome.kind === 'requested' ? 'friends.requestSent' : 'friends.nowFriends',
            name: outcome.username,
          },
        };
  }

  private async create(name: string): Promise<{ done: boolean; message: Message }> {
    const key = await this.store.createGroup(name);
    return key
      ? { done: false, message: { key } }
      : { done: true, message: { key: 'friends.groupCreated' } };
  }

  /** Null once it has the new name: the field goes back to the search */
  private async rename(name: string): Promise<{ done: boolean; message: Message } | null> {
    const key = await this.store.renameGroup(this.renamingId()!, name);
    return key ? { done: false, message: { key } } : null;
  }

  /** What was said about the last name is old news once another one is written */
  protected typing(text: string): void {
    this.text.set(text);
    this.outcome.set(null);
  }

  protected toggleGroup({ key, open }: GroupSection): void {
    // While searching they are all open
    if (!this.search()) {
      this.view.fold([key], open);
    }
  }

  protected foldAll(folded: boolean): void {
    this.view.fold([...this.store.groups().map(({ id }) => groupKey(id)), GENERAL], folded);
    this.closeMenu();
  }

  protected toggleOffline(): void {
    this.view.toggleOffline();
    this.closeMenu();
  }

  protected openMenu(menu: Menu): void {
    this.opened.set(menu);
    this.focusOption(0);
  }

  protected pickFriends(group: FriendGroup): void {
    this.pool.set(
      this.store
        .friends()
        .filter(({ groupId }) => groupId !== group.id)
        .map(({ id, groupId }) => ({ id, groupId: groupId ?? null })),
    );
    this.openMenu({ kind: 'pick', id: group.id });
  }

  /** Into the group, or back to where they were. The menu stays open, to add several */
  protected async togglePick({ friend, from, inGroup }: Pick): Promise<void> {
    const group = inGroup ? from : this.menuGroup();
    if (!(await this.store.moveTo(friend.id, group?.id ?? null))) {
      this.outcome.set({ key: 'friends.failed', error: true });
    }
  }

  protected backToFriend(friend: Friend): void {
    this.opened.set({ kind: 'friend', id: friend.id });
    this.focusOption(MOVE_OPTION);
  }

  protected moveFromMenu(friend: Friend, key: string): void {
    this.closeMenu();
    void this.move(friend, key);
  }

  /** To the group with this key, unless they are in it */
  private async move(friend: Friend, key: string): Promise<void> {
    const group = this.store.groups().find(({ id }) => groupKey(id) === key) ?? null;
    if (key === this.keyOf(friend) || (!group && key !== GENERAL)) {
      return;
    }
    this.outcome.set({
      key: 'friends.movedTo',
      name: friend.username,
      group: group?.name ?? this.language.translate('friends.general'),
    });
    if (!(await this.store.moveTo(friend.id, group?.id ?? null))) {
      this.outcome.set({ key: 'friends.failed', error: true });
    }
  }

  protected startRenaming(group: FriendGroup): void {
    this.use('rename');
    this.renamingId.set(group.id);
    this.text.set(group.name);
    afterNextRender(() => this.field()?.nativeElement.focus(), { injector: this.injector });
  }

  protected askToDelete(group: FriendGroup): void {
    this.opened.set(null);
    this.deletingId.set(group.id);
  }

  protected keepGroup(group: FriendGroup): void {
    this.deletingId.set(null);
    this.anchor({ kind: 'group', id: group.id })?.focus();
  }

  protected async deleteGroup(group: FriendGroup): Promise<void> {
    this.deletingId.set(null);
    // Its name was being changed
    if (this.renamingId() === group.id && this.tool() === 'rename') {
      this.use('search');
    }
    const key = await this.store.deleteGroup(group.id);
    this.outcome.set(key && { key, error: true });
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
    this.outcome.set({ key: 'friends.challengeSent', name: friend.username });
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
    this.opened.set(null);
    const removed = await this.store.remove(friend.id);
    this.outcome.set(removed ? null : { key: 'friends.failed', error: true });
  }

  /** The focus goes back to what opened the menu, also when it is somewhere else by then */
  protected closeMenu(): void {
    const menu = this.opened();
    this.opened.set(null);
    afterNextRender(() => this.anchor(menu)?.focus(), { injector: this.injector });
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

  private findGroup(id: number | null): FriendGroup | null {
    return this.store.groups().find((group) => group.id === id) ?? null;
  }

  /** The group a friend is in, by its key */
  private keyOf({ groupId }: Friend): string {
    return groupKey(this.findGroup(groupId ?? null)?.id);
  }

  /** The row or the button that opens a menu */
  private anchor(menu: Menu | null): HTMLElement | null {
    if (!menu) {
      return null;
    }
    const name =
      menu.kind === 'list'
        ? 'list'
        : `${menu.kind === 'group' || menu.kind === 'pick' ? 'group' : 'friend'}-${menu.id}`;
    return this.dialog().nativeElement.querySelector(`[data-anchor="${name}"]`);
  }

  private options(): HTMLElement[] {
    return [
      ...(this.menuBox()?.nativeElement.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []),
    ];
  }
}
