import { afterNextRender, ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { AuthStore } from '../store/auth.store';

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Button],
})
export class HomeComponent {
  protected readonly authStore = inject(AuthStore);
  /**
   * The page is prerendered without a user, so the menu waits for the browser, where the
   * session is known. Otherwise the first render would not match the prerendered HTML.
   */
  protected readonly ready = signal(false);

  constructor() {
    afterNextRender(() => this.ready.set(true));
  }
}
