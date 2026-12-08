import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ThemeId } from '../../models/trainer.model';
import { LanguageService } from '../../services/language.service';
import { CardComponent } from '../../shared/Card/card.component';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { InventoryStore } from '../../store/inventory.store';
import { TrainerStore } from '../../store/trainer.store';
import { THEMES } from '../../Trainer/catalog/catalog';

/** Card of the settings to choose the theme of the app among the ones the trainer has */
@Component({
  selector: 'app-theme-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CardComponent, TranslatePipe, RouterLink],
  template: `
    <app-card
      [heading]="'settings.theme' | translate"
      headingId="theme-heading"
      data-theme-settings
    >
      <p class="text-sm text-white/80" id="theme-hint">{{ 'settings.themeHint' | translate }}</p>
      <ul class="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-describedby="theme-hint">
        @for (theme of owned(); track theme.id) {
          <li>
            <button
              type="button"
              class="picker-option"
              [attr.aria-pressed]="theme.id === trainer.themeId()"
              [disabled]="trainer.saving()"
              (click)="choose(theme.id)"
              [attr.data-choose-theme]="theme.id"
            >
              <span
                class="flex h-8 w-full overflow-hidden rounded-md border-2 border-gray-900"
                [attr.data-theme]="theme.id"
                aria-hidden="true"
              >
                <span class="flex-1 bg-dex-sky"></span>
                <span class="flex-1 bg-dex-bar"></span>
                <span class="flex-1 bg-dex-frame"></span>
                <span class="flex-1 bg-dex-red"></span>
              </span>
              <span class="font-bold text-gray-900">{{ theme.name }}</span>
              @if (theme.id === trainer.themeId()) {
                <span class="text-xs font-bold text-gray-700"
                  >{{ 'shop.inUse' | translate }} ✓</span
                >
              }
            </button>
          </li>
        }
      </ul>
      @if (trainer.saveError(); as error) {
        <p class="notice-error text-sm font-bold" role="alert">{{ error | translate }}</p>
      }
      <a
        cardActions
        class="card-button card-button--ghost"
        routerLink="/shop"
        [queryParams]="{ section: 'themes' }"
        data-themes-shop
        >{{ 'settings.toShop' | translate }}</a
      >
    </app-card>
  `,
})
export class ThemeSettingsComponent {
  protected readonly trainer = inject(TrainerStore);
  private readonly inventory = inject(InventoryStore);
  private readonly language = inject(LanguageService).language;

  /** Kanto, which everybody has, and the themes bought */
  protected readonly owned = computed(() =>
    THEMES.filter(({ id, price }) => price === 0 || this.inventory.owns('theme', id)).map(
      ({ id, name }) => ({ id, name: name[this.language()] }),
    ),
  );

  constructor() {
    // To know which themes have been bought
    this.inventory.show();
    this.trainer.dismissError();
  }

  protected choose(id: ThemeId): void {
    if (id !== this.trainer.themeId()) {
      void this.trainer.change({ theme: id });
    }
  }
}
