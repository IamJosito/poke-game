import { effect, inject, Injectable, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { TranslationKey } from '../i18n/translations';
import { LanguageService } from './language.service';

/** The route titles are translation keys; the tab title also follows the language */
@Injectable({ providedIn: 'root' })
export class TranslatedTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly language = inject(LanguageService);
  private readonly key = signal<TranslationKey | null>(null);

  constructor() {
    super();
    effect(() => this.apply());
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.key.set((this.buildTitle(snapshot) as TranslationKey | undefined) ?? null);
    // Right away too: the prerender must not depend on when the effect runs
    this.apply();
  }

  private apply(): void {
    const key = this.key();
    if (key) {
      this.title.setTitle(this.language.translate(key));
    }
  }
}
