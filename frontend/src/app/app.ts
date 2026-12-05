import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { LoadingScreenComponent } from './shared/LoadingScreen/loading-screen';
import { Music } from './sound/music';
import { SoundService } from './sound/sound.service';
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
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, LoadingScreenComponent],
})
export class App {
  protected readonly loadingStore = inject(LoadingStore);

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
