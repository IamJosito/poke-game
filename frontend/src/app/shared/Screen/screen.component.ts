import { faBars } from '@fortawesome/free-solid-svg-icons/faBars';
import { faArrowLeft } from '@fortawesome/free-solid-svg-icons/faArrowLeft';
import { IconComponent } from '../Icon/icon';
import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../store/auth.store';
import { BoxComponent } from '../../Box/box.component';
import { FullscreenButtonComponent } from '../FullscreenButton/fullscreen-button';
import { LanguageSelectorComponent } from '../LanguageSelector/language-selector';
import { PageLeaveService } from '../can-leave.guard';
import { PokeBallComponent } from '../PokeBall/poke-ball';
import { SoundToggleComponent } from '../SoundToggle/sound-toggle';
import { FooterInfoComponent } from '../FooterInfo/footer-info';
import { NavDrawerComponent } from '../NavDrawer/nav-drawer';
import { SidebarComponent } from '../Sidebar/sidebar';
import { UpcomingMenuComponent } from '../UpcomingMenu/upcoming-menu';
import { StarterPackComponent } from '../StarterPack/starter-pack';
import { WalletComponent } from '../Wallet/wallet';
import { ReputationComponent } from '../Reputation/reputation';
import { TrainerCardComponent } from '../../Trainer/TrainerCard/trainer-card';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/**
 * Frame shared by every page: title bar, menu, body and bottom bar. Project extra content with
 * the `screenStatus` (next to the wallet), `screenEnd` (right end of the title bar) and
 * `screenActions` (bottom bar) attributes.
 */
@Component({
  selector: 'app-screen',
  templateUrl: './screen.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IconComponent,
    TranslatePipe,
    RouterLink,
    UpcomingMenuComponent,
    PokeBallComponent,
    LanguageSelectorComponent,
    SidebarComponent,
    NavDrawerComponent,
    FooterInfoComponent,
    TrainerCardComponent,
    BoxComponent,
    FullscreenButtonComponent,
    SoundToggleComponent,
    WalletComponent,
    ReputationComponent,
    StarterPackComponent,
  ],
  host: { class: 'flex h-dvh flex-col bg-dex-sky' },
})
export class ScreenComponent {
  protected readonly icons = { menu: faBars, back: faArrowLeft };
  protected readonly authStore = inject(AuthStore);
  private readonly pageLeave = inject(PageLeaveService);

  readonly heading = input.required<string>();
  /** Route of the "Back" button of the title bar, which is hidden without it */
  readonly backLink = input<string | null>(null);
  /** Off where the user cannot go anywhere yet, like the loading screen */
  readonly navigation = input(true);
  /** The Box or the trainer card, over the page, has been closed */
  readonly overlayClosed = output<void>();

  protected readonly drawerOpen = signal(false);
  protected readonly cardOpen = signal(false);
  protected readonly boxOpen = signal(false);

  protected closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  protected openCardFromDrawer(): void {
    this.drawerOpen.set(false);
    this.openCard();
  }

  protected openBoxFromDrawer(): void {
    this.drawerOpen.set(false);
    this.openBox();
  }

  protected openCard(): void {
    this.pageLeave.leave(() => this.cardOpen.set(true));
  }

  protected closeCard(): void {
    this.cardOpen.set(false);
    this.overlayClosed.emit();
  }

  protected closeBox(): void {
    this.boxOpen.set(false);
    this.overlayClosed.emit();
  }

  /** For the pages that lead to the Box */
  openBox(): void {
    this.pageLeave.leave(() => this.boxOpen.set(true));
  }
}
