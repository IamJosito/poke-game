import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LoadingScreenComponent } from './shared/LoadingScreen/loading-screen';
import { LoadingStore } from './store/loading.store';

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
}
