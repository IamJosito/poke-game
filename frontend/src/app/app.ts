import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthDialogComponent } from './Auth/AuthDialog/auth-dialog';
import { PatchNotesComponent } from './PatchNotes/patch-notes.component';
import { PatchNotesService } from './PatchNotes/patch-notes.service';
import { LoadingScreenComponent } from './shared/LoadingScreen/loading-screen';
import type { Music } from './sound/music/track';
import { SoundService } from './sound/sound.service';
import { AuthDialogService } from './services/auth-dialog.service';
import { SessionStorageService } from './services/session-storage.service';
import { LoadingStore } from './store/loading.store';
import { MotionStore } from './store/motion.store';
import { ThemeService } from './theme/theme.service';
import { ToastsComponent } from './shared/Toast/toasts';
import { NoticesComponent } from './shared/Notices/notices';

/** Tune of each section; every other page plays the one of the menus */
const SECTION_MUSIC: Record<string, Music> = {
  pokedex: 'pokedex',
  shop: 'shop',
  workshop: 'workshop',
  arcade: 'arcade',
  // The story is the minigame of the throws, from the tall grass on
  minigames: 'throw',
  training: 'training',
  idle: 'idle',
  'idle/farm': 'farm',
  'idle/mine': 'mine',
};

/** Tune of a page, from its address */
export function musicFor(url: string): Music {
  const [, section = '', page = ''] = url.split(/[/?#]/);
  return SECTION_MUSIC[`${section}/${page}`] ?? SECTION_MUSIC[section] ?? 'menu';
}

@Component({
  selector: 'app-root',
  // The page waits behind the loading screen, so nothing is requested twice
  template: `
    @if (loadingStore.active()) {
      <app-loading-screen [progress]="loadingStore.progress()" />
    } @else {
      <router-outlet />
    }
    <!-- Logging in is optional, so its dialog opens over any page -->
    @if (authDialog.dialog()) {
      @defer (on immediate) {
        <app-auth-dialog />
      }
    }
    <!-- Over any page, also right after a login or when the app opens -->
    @if (patchNotes.open()) {
      @defer (on immediate) {
        <app-patch-notes (closed)="patchNotes.close()" />
      }
    }
    <!-- What an admin did to the account, as soon as it happens and never over a minigame -->
    <!-- Out of the initial bundle; on the server it never loads, so no stream is opened there -->
    @defer (on immediate) {
      <app-notices />
    }
    <app-toasts />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    LoadingScreenComponent,
    PatchNotesComponent,
    AuthDialogComponent,
    ToastsComponent,
    NoticesComponent,
  ],
})
export class App {
  protected readonly authDialog = inject(AuthDialogService);
  protected readonly loadingStore = inject(LoadingStore);
  protected readonly patchNotes = inject(PatchNotesService);

  constructor() {
    // The theme of the trainer is on from the start, and follows every change
    inject(ThemeService);
    // And so is the animation level, which the styles read from the page
    inject(MotionStore);
    const sound = inject(SoundService);
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(({ urlAfterRedirects }) => sound.playMusic(musicFor(urlAfterRedirects)));

    // A user who comes back with the session still open gets the notes of a new version once, as
    // soon as the app is ready: logging in is not the only way to start after an update
    const session = inject(SessionStorageService);
    effect(() => {
      if (this.loadingStore.active()) {
        return;
      }
      untracked(() => {
        const user = session.user();
        if (user) {
          this.patchNotes.announceIfNew(user.id);
        }
      });
    });
  }
}
