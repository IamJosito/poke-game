import { NgOptimizedImage } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslationKey } from '../i18n/translations';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { AuthStore } from '../store/auth.store';
import { MotionStore } from '../store/motion.store';
import {
  MENU_ARCADE_IMAGE,
  MENU_IDLE_IMAGE,
  MENU_IDLE_STILL_IMAGE,
  MENU_STORY_IMAGE,
  MENU_TRAINING_IMAGE,
} from './menu-artwork';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';

type Section = {
  link: string;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
  imageUrl: string;
  /** Frame shown instead of an animated image when the player asks for reduced motion */
  stillUrl?: string;
};

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, NgOptimizedImage, RouterLink, ScreenComponent],
})
export class HomeComponent {
  protected readonly authStore = inject(AuthStore);
  protected readonly motion = inject(MotionStore);
  protected readonly sections: Section[] = [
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
    {
      link: '/idle',
      titleKey: 'home.idleTitle',
      descriptionKey: 'home.idleDescription',
      imageUrl: MENU_IDLE_IMAGE,
      stillUrl: MENU_IDLE_STILL_IMAGE,
    },
    {
      link: '/training',
      titleKey: 'home.trainingTitle',
      descriptionKey: 'home.trainingDescription',
      imageUrl: MENU_TRAINING_IMAGE,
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
