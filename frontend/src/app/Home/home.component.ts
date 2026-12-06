import { NgOptimizedImage } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslationKey } from '../i18n/translations';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { AuthStore } from '../store/auth.store';
import { APP_VERSION } from '../version';
import {
  MENU_ARCADE_IMAGE,
  MENU_BOX_IMAGE,
  MENU_POKEDEX_IMAGE,
  MENU_STORY_IMAGE,
} from './menu-artwork';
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
  protected readonly version = APP_VERSION;
  protected readonly sections: Section[] = [
    {
      link: '/pokedex',
      titleKey: 'common.pokedex',
      descriptionKey: 'home.pokedexDescription',
      imageUrl: MENU_POKEDEX_IMAGE,
    },
    {
      link: '/box',
      titleKey: 'home.boxTitle',
      descriptionKey: 'home.boxDescription',
      imageUrl: MENU_BOX_IMAGE,
    },
    {
      link: '/minigames',
      titleKey: 'home.storyTitle',
      descriptionKey: 'home.storyDescription',
      imageUrl: MENU_STORY_IMAGE,
    },
    {
      link: '/arcade',
      titleKey: 'home.arcadeTitle',
      descriptionKey: 'home.arcadeDescription',
      imageUrl: MENU_ARCADE_IMAGE,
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
