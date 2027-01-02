import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ThemeId } from '../../models/trainer.model';
import { LanguageService } from '../../services/language.service';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { SparkleComponent } from '../../shared/Sparkle/sparkle';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { InventoryStore } from '../../store/inventory.store';
import { ShinyShopStore } from '../../store/shiny-shop.store';
import { TrainerStore } from '../../store/trainer.store';
import { SHINY_STYLE_UPGRADE, SHINY_THEME, THEMES } from '../../Trainer/catalog/catalog';

/** Card of the settings to choose the theme of the app among the ones the trainer has */
@Component({
  selector: 'app-theme-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink, PgIconComponent, SparkleComponent, NgTemplateOutlet],
  template: `
    <section
      class="pg-card flex flex-col gap-2.5"
      aria-labelledby="theme-heading"
      data-theme-settings
    >
      <h2 id="theme-heading" class="m-0 text-[20px] font-bold leading-[1.15]">
        {{ 'settings.theme' | translate }}
      </h2>
      <p class="pg-mut m-0" id="theme-hint">{{ 'settings.themeHint' | translate }}</p>
      <ul
        class="m-0 grid list-none grid-cols-2 gap-3 p-[2px] md:grid-cols-4"
        aria-describedby="theme-hint"
      >
        @for (theme of owned(); track theme.id) {
          @let worn = theme.id === trainer.themeId();
          <li>
            <button
              type="button"
              class="pg-slot !gap-2 h-28 w-full"
              [class.pg-sel]="worn"
              [attr.aria-pressed]="worn"
              [disabled]="trainer.saving()"
              (click)="choose(theme.id)"
              [attr.data-choose-theme]="theme.id"
            >
              <span
                class="flex h-[54px] w-28 overflow-hidden rounded-xl border-2 border-[var(--cline)]"
                [attr.data-theme]="theme.id"
                aria-hidden="true"
              >
                <span class="flex-1 bg-pg-bg"></span>
                <span class="flex-1 bg-pg-inner"></span>
                <span class="flex-1 bg-pg-line2"></span>
                <span class="flex-1 bg-pg-card"></span>
              </span>
              <span>{{ theme.name }}</span>
              <small>{{ (worn ? 'shop.inUse' : 'shop.owned') | translate }}</small>
            </button>
          </li>
        }
        @if (locked(); as theme) {
          <li>
            <ng-template #preview>
              <span
                class="flex h-[54px] w-28 overflow-hidden rounded-xl border-2 border-[var(--cline)]"
                [attr.data-theme]="theme.id"
                aria-hidden="true"
              >
                <span class="flex-1 bg-pg-bg"></span>
                <span class="flex-1 bg-pg-inner"></span>
                <span class="flex-1 bg-pg-line2"></span>
                <span class="flex-1 bg-pg-card"></span>
              </span>
              <span class="flex items-center gap-1.5">
                <app-sparkle [size]="14" />
                {{ theme.name }}
              </span>
              <small class="leading-tight">{{ 'shinyStyle.locked' | translate }}</small>
            </ng-template>
            @if (shopOpen()) {
              <a
                class="pg-slot !gap-2 h-full min-h-28 w-full text-center no-underline"
                routerLink="/shop/tokens"
                [attr.data-locked-theme]="theme.id"
              >
                <ng-container [ngTemplateOutlet]="preview" />
              </a>
            } @else {
              <div
                class="pg-slot !gap-2 h-full min-h-28 w-full text-center"
                [attr.data-locked-theme]="theme.id"
              >
                <ng-container [ngTemplateOutlet]="preview" />
              </div>
            }
          </li>
        }
      </ul>
      @if (trainer.saveError(); as error) {
        <p class="m-0 font-bold text-[#b3261e]" role="alert">{{ error | translate }}</p>
      }
      <div>
        <a
          class="pg-btn pg-lt max-md:w-full"
          routerLink="/shop"
          [queryParams]="{ section: 'themes' }"
          data-themes-shop
        >
          <app-pg-icon name="shop" [size]="18" />
          {{ 'settings.toShop' | translate }}
        </a>
      </div>
    </section>
  `,
  host: { class: 'block' },
})
export class ThemeSettingsComponent {
  protected readonly trainer = inject(TrainerStore);
  private readonly inventory = inject(InventoryStore);
  private readonly shinyShop = inject(ShinyShopStore);
  private readonly language = inject(LanguageService).language;

  /** Whether the door of the shiny token shop is there to go through */
  protected readonly shopOpen = computed(() => this.shinyShop.open());

  /** Kanto, which everybody has, the themes bought and the one of the shiny token shop once got */
  protected readonly owned = computed(() =>
    [
      ...THEMES.filter(({ id, price }) => price === 0 || this.inventory.owns('theme', id)),
      ...(this.shinyShop.has(SHINY_STYLE_UPGRADE) ? [SHINY_THEME] : []),
    ].map(({ id, name }) => ({ id, name: name[this.language()] })),
  );
  /** The one of the shiny token shop until it is got, which says where it comes from */
  protected readonly locked = computed(() =>
    this.shinyShop.has(SHINY_STYLE_UPGRADE)
      ? null
      : { id: SHINY_THEME.id, name: SHINY_THEME.name[this.language()] },
  );

  constructor() {
    // To know which themes have been bought
    this.inventory.show();
    void this.shinyShop.load();
    this.trainer.dismissError();
  }

  protected choose(id: ThemeId): void {
    if (id !== this.trainer.themeId()) {
      void this.trainer.change({ theme: id });
    }
  }
}
