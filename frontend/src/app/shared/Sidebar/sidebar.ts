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
import { SoundToggleComponent } from '../SoundToggle/sound-toggle';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Icons of the options, drawn on a 24 by 24 grid */
export const SIDEBAR_ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  pokedex:
    'M6 3h12a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2zM12 6a3 3 0 100 6 3 3 0 000-6zM8 17h8',
  // A crate with its lid, and a Poké Ball drawn on its front in the template
  box: 'M3 8h18v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8zM2 4h20v4H2zM12 12v5',
  // A shop with its awning
  shop: 'M3 9l2-5h14l2 5M3 9h18M3 9a3 3 0 006 0 3 3 0 006 0 3 3 0 006 0M5 12v8h14v-8M10 20v-5h4v5',
  // A hammer
  workshop: 'M14 4l6 6-3 3-6-6zM12.5 9.5L4 18l2 2 8.5-8.5',
  // A parcel, for the shop and the workshop
  supplies: 'M12 3l8 4v10l-8 4-8-4V7zM4 7l8 4 8-4M12 11v10M8 5l8 4',
  // A backpack
  bag: 'M8 7V5a4 4 0 0 1 8 0v2M5 7h14l1 13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM9 12h6',
  card: 'M5 5h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM9 9a2 2 0 100 4 2 2 0 000-4zM6 17c.5-2.5 5.5-2.5 6 0M14 10h4M14 14h3',
  settings:
    'M12 9a3 3 0 100 6 3 3 0 000-6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z',
  // A shield, for the admin panel
  admin: 'M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z',
  chevron: 'M6 9l6 6 6-6',
  logOut: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9',
  logIn: 'M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4M10 17l-5-5 5-5M5 12h12',
};

/**
 * Menu of the trainer: the pages they can go to, their trainer card, and logging in or out.
 * It stays at the left of the screen, and in a drawer opened from the title bar on phones.
 */
@Component({
  selector: 'app-sidebar',
  templateUrl: './sidebar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, NgOptimizedImage, RouterLink, RouterLinkActive, SoundToggleComponent],
  host: { class: 'flex h-full min-h-0 flex-col' },
})
export class SidebarComponent {
  protected readonly authStore = inject(AuthStore);
  private readonly trainerStore = inject(TrainerStore);

  protected readonly icons = SIDEBAR_ICONS;
  protected readonly spriteUrl = computed(() => trainerSpriteUrl(this.trainerStore.spriteId()));
  private readonly url = inject(Router).url;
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
    this.navigated.emit();
    this.authStore.logout();
  }
}
