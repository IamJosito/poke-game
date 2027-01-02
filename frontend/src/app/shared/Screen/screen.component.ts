import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Params, RouterLink } from '@angular/router';
import { AuthStore } from '../../store/auth.store';
import { FriendsButtonComponent } from '../Friends/friends-button';
import { LanguageSelectorComponent } from '../LanguageSelector/language-selector';
import { currentUrl } from '../Navigation/current-url';
import {
  ADMIN_ITEM,
  ADVENTURE_ITEMS,
  isCurrent,
  isInside,
  LEADERS_ITEM,
  NavItem,
  POKEMON_ITEMS,
  RESOURCES_ITEMS,
  SETTINGS_ITEM,
  TabId,
  tabOf,
} from '../Navigation/nav-items';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { ReputationComponent } from '../Reputation/reputation';
import { SidebarComponent } from '../Sidebar/sidebar';
import { SoundToggleComponent } from '../SoundToggle/sound-toggle';
import { StarterPackComponent } from '../StarterPack/starter-pack';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { WalletComponent } from '../Wallet/wallet';
import { MoreSheetComponent } from '../MoreSheet/more-sheet';

/** The five tabs of the bottom bar of a phone; «More» opens a sheet instead of a page */
const TABS = [
  { id: 'home', label: 'nav.home', icon: 'home', path: '/' },
  { id: 'adventure', label: 'nav.groupAdventure', icon: 'story', path: LEADERS_ITEM.path },
  { id: 'pokemon', label: 'nav.groupPokemon', icon: 'box', path: '/box' },
  { id: 'resources', label: 'nav.groupResources', icon: 'bag', path: '/shop' },
] as const;

/**
 * Frame shared by every page: the menu at the left of wide screens, the title bar with the
 * reputation and the money, the title of the page with its way back, and, on phones, the bar of
 * five tabs with the shortcuts to the sections of the group. Project extra content with
 * `screenHeadingNote` (a short detail after the title), the `screenStatus` and `screenEnd` attributes (title bar) and `screenActions` (wide screens, under
 * the page).
 */
@Component({
  selector: 'app-screen',
  templateUrl: './screen.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    RouterLink,
    PgIconComponent,
    LanguageSelectorComponent,
    SidebarComponent,
    SoundToggleComponent,
    WalletComponent,
    ReputationComponent,
    StarterPackComponent,
    MoreSheetComponent,
    FriendsButtonComponent,
  ],
  host: { class: 'pg-screen flex h-[var(--svh)] bg-[var(--bg)] text-[var(--txt)]' },
})
export class ScreenComponent {
  protected readonly authStore = inject(AuthStore);

  readonly heading = input.required<string>();
  /** Route of the round «Back» button next to the title, which is hidden without it */
  readonly backLink = input<string | null>(null);
  /** What the address of `backLink` asks for */
  readonly backQuery = input<Params>({});
  /** The title is there even with no way back next to it */
  readonly titled = input(false);
  /** The «Back» button goes nowhere: it says `back`. For what is over a page without being one */
  readonly backAction = input(false);
  readonly back = output<void>();
  /** Off where the user cannot go anywhere yet, like the loading screen */
  readonly navigation = input(true);
  /** On a phone, the game takes the whole screen: no bar of tabs and no shortcuts */
  readonly immersive = input(false);
  /** Off where the page already invites a visitor to log in */
  readonly guestNotice = input(true);
  /** The darker air of the shiny token shop */
  readonly tone = input<'shiny' | null>(null);

  protected readonly tabs = TABS;
  protected readonly moreOpen = signal(false);

  /** The address on screen, which also tells the tab and the shortcuts */
  private readonly url = currentUrl();
  protected readonly tab = computed<TabId | null>(() => tabOf(this.url()));

  /** The pages of the group of the tab on screen, for the shortcuts under the title bar */
  protected readonly shortcuts = computed((): readonly NavItem[] => {
    switch (this.tab()) {
      case 'adventure':
        return ADVENTURE_ITEMS;
      case 'pokemon':
        return POKEMON_ITEMS;
      case 'resources':
        return RESOURCES_ITEMS;
      case 'more':
        return ['/reputation', '/friends'].some((path) => isInside(this.url(), path))
          ? []
          : this.authStore.isAdmin() || this.authStore.isTester()
            ? [SETTINGS_ITEM, ADMIN_ITEM]
            : [SETTINGS_ITEM];
      default:
        return [];
    }
  });

  protected isCurrent(item: NavItem): boolean {
    return isCurrent(this.url(), item);
  }
}
