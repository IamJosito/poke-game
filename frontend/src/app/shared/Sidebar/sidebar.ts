import { faArrowRightFromBracket } from '@fortawesome/free-solid-svg-icons/faArrowRightFromBracket';
import { faArrowRightToBracket } from '@fortawesome/free-solid-svg-icons/faArrowRightToBracket';
import { faBagShopping } from '@fortawesome/free-solid-svg-icons/faBagShopping';
import { faBox } from '@fortawesome/free-solid-svg-icons/faBox';
import { faBoxArchive } from '@fortawesome/free-solid-svg-icons/faBoxArchive';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons/faChevronDown';
import { faDumbbell } from '@fortawesome/free-solid-svg-icons/faDumbbell';
import { faGear } from '@fortawesome/free-solid-svg-icons/faGear';
import { faHammer } from '@fortawesome/free-solid-svg-icons/faHammer';
import { faHouse } from '@fortawesome/free-solid-svg-icons/faHouse';
import { faIdCard } from '@fortawesome/free-solid-svg-icons/faIdCard';
import { faShield } from '@fortawesome/free-solid-svg-icons/faShield';
import { faShop } from '@fortawesome/free-solid-svg-icons/faShop';
import { faTabletScreenButton } from '@fortawesome/free-solid-svg-icons/faTabletScreenButton';
import { IconComponent } from '../Icon/icon';
import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthStore } from '../../store/auth.store';
import { TrainerStore } from '../../store/trainer.store';
import { trainerSpriteUrl } from '../../transformer/trainer.transformer';
import { PageLeaveService } from '../can-leave.guard';
import { SoundToggleComponent } from '../SoundToggle/sound-toggle';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Icons of the options */
export const SIDEBAR_ICONS = {
  home: faHouse,
  pokedex: faTabletScreenButton,
  box: faBoxArchive,
  shop: faShop,
  workshop: faHammer,
  // A parcel, for the shop and the workshop
  supplies: faBox,
  bag: faBagShopping,
  training: faDumbbell,
  card: faIdCard,
  settings: faGear,
  // A shield, for the admin panel
  admin: faShield,
  chevron: faChevronDown,
  logOut: faArrowRightFromBracket,
  logIn: faArrowRightToBracket,
};

/**
 * Menu of the trainer: the pages they can go to, their trainer card, and logging in or out.
 * It stays at the left of the screen, and in a drawer opened from the title bar on phones.
 */
@Component({
  selector: 'app-sidebar',
  templateUrl: './sidebar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IconComponent,
    TranslatePipe,
    NgOptimizedImage,
    RouterLink,
    RouterLinkActive,
    SoundToggleComponent,
  ],
  host: { class: 'flex h-full min-h-0 flex-col' },
})
export class SidebarComponent {
  protected readonly authStore = inject(AuthStore);
  private readonly trainerStore = inject(TrainerStore);

  protected readonly icons = SIDEBAR_ICONS;
  protected readonly spriteUrl = computed(() => trainerSpriteUrl(this.trainerStore.spriteId()));
  private readonly url = inject(Router).url;
  private readonly pageLeave = inject(PageLeaveService);
  /** Where things are got; open while one of its pages is on screen */
  protected readonly suppliesOpen = signal(/^\/(shop|workshop)/.test(this.url));
  protected readonly supplySections = [
    { path: '/shop', label: 'nav.shop', icon: SIDEBAR_ICONS.shop },
    { path: '/workshop', label: 'nav.workshop', icon: SIDEBAR_ICONS.workshop },
  ] as const;
  /** The sections of the admin panel; open while one of them is on screen */
  protected readonly adminOpen = signal(this.url.startsWith('/admin'));
  private readonly allSections = [
    { path: '/admin/users', label: 'adminUsers.heading' },
    { path: '/admin/resources', label: 'admin.resources' },
    { path: '/admin/give-pokemon', label: 'admin.givePokemon' },
    { path: '/admin/sets', label: 'admin.sets' },
    { path: '/admin/prices', label: 'admin.prices' },
    { path: '/admin/history', label: 'admin.history' },
  ] as const;
  /** A TESTER only has the saved batches */
  protected readonly adminSections = computed(() =>
    this.authStore.isAdmin()
      ? this.allSections
      : this.allSections.filter(({ path }) => path === '/admin/sets'),
  );

  /** Something was chosen, so a drawer around the menu can close */
  readonly navigated = output<void>();
  readonly cardRequested = output<void>();
  readonly boxRequested = output<void>();

  protected logIn(): void {
    this.navigated.emit();
    this.authStore.openLogin();
  }

  protected logOut(): void {
    // Asked first: the drawer that holds this menu closes with `navigated`
    this.pageLeave.leave(() => void this.authStore.logout());
    this.navigated.emit();
  }
}
