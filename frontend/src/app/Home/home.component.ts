import { NgOptimizedImage } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslationKey } from '../i18n/translations';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { AuthStore } from '../store/auth.store';
import { artworkUrl } from '../transformer/pokemon.transformer';
import { MENU_MINIGAMES_ID, MENU_POKEDEX_ID } from './menu-artwork';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';

type Section = {
  link: string;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
  imageUrl: string;
};

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, NgOptimizedImage, RouterLink, ScreenComponent],
})
export class HomeComponent {
  protected readonly authStore = inject(AuthStore);
  protected readonly sections: Section[] = [
    {
      link: '/pokedex',
      titleKey: 'common.pokedex',
      descriptionKey: 'home.pokedexDescription',
      imageUrl: artworkUrl(MENU_POKEDEX_ID),
    },
    {
      link: '/minigames',
      titleKey: 'home.minigamesTitle',
      descriptionKey: 'home.minigamesDescription',
      imageUrl: artworkUrl(MENU_MINIGAMES_ID),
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
