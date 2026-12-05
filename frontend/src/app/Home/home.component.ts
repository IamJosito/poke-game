import { NgOptimizedImage } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { AuthStore } from '../store/auth.store';

const ARTWORK_URL =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, RouterLink, ScreenComponent],
})
export class HomeComponent {
  protected readonly authStore = inject(AuthStore);
  protected readonly sections = [
    {
      link: '/pokedex',
      title: 'Pokédex',
      description: 'Browse the Pokémon you have caught.',
      imageUrl: `${ARTWORK_URL}/25.png`,
    },
    {
      link: '/minigames',
      title: 'Capture minigames',
      description: 'Play to catch new Pokémon.',
      imageUrl: `${ARTWORK_URL}/143.png`,
    },
  ];
  /**
   * The page is prerendered without a user, so the menu waits for the browser, where the
   * session is known. Otherwise the first render would not match the prerendered HTML.
   */
  protected readonly ready = signal(false);

  constructor() {
    afterNextRender(() => this.ready.set(true));
  }
}
