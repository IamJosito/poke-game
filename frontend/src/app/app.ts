import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthDialogComponent } from './Auth/AuthDialog/auth-dialog';
import { PatchNotesComponent } from './PatchNotes/patch-notes.component';
import { PatchNotesService } from './PatchNotes/patch-notes.service';
import { LoadingScreenComponent } from './shared/LoadingScreen/loading-screen';
import { Music } from './sound/music';
import { SoundService } from './sound/sound.service';
import { AuthDialogService } from './services/auth-dialog.service';
import { LoadingStore } from './store/loading.store';

/** Tune of each section; every other page plays the one of the menus */
const SECTION_MUSIC: Record<string, Music> = {
  pokedex: 'pokedex',
  minigames: 'wild',
};

/** Tune of a page, from its address */
export function musicFor(url: string): Music {
  const section = url.split(/[/?#]/)[1] ?? '';
  return SECTION_MUSIC[section] ?? 'menu';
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
    <!-- Over any page, also right after a login -->
    @if (patchNotes.open()) {
      @defer (on immediate) {
        <app-patch-notes (closed)="patchNotes.close()" />
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, LoadingScreenComponent, PatchNotesComponent, AuthDialogComponent],
})
export class App {
  protected readonly authDialog = inject(AuthDialogService);
  protected readonly loadingStore = inject(LoadingStore);
  protected readonly patchNotes = inject(PatchNotesService);

  constructor() {
    const sound = inject(SoundService);
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(({ urlAfterRedirects }) => sound.playMusic(musicFor(urlAfterRedirects)));
  }
}
