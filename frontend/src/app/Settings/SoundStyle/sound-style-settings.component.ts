import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SoundStyleId } from '../../models/trainer.model';
import { LanguageService } from '../../services/language.service';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { InventoryStore } from '../../store/inventory.store';
import { TrainerStore } from '../../store/trainer.store';
import { SOUND_STYLES, soundStyleTape } from '../../Trainer/catalog/catalog';

/** Card of the settings to choose the sound pack among the ones the trainer has */
@Component({
  selector: 'app-sound-style-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink, PgIconComponent, NgOptimizedImage],
  template: `
    <section
      class="pg-card flex flex-col gap-2.5"
      aria-labelledby="sound-style-heading"
      data-sound-style-settings
    >
      <h2 id="sound-style-heading" class="m-0 text-[20px] font-bold leading-[1.15]">
        {{ 'settings.soundStyle' | translate }}
      </h2>
      <p class="pg-mut m-0" id="sound-style-hint">{{ 'settings.soundStyleHint' | translate }}</p>
      <ul
        class="m-0 grid list-none grid-cols-2 gap-3 p-[2px] md:grid-cols-3"
        aria-describedby="sound-style-hint"
      >
        @for (style of owned(); track style.id) {
          @let worn = style.id === trainer.soundStyleId();
          <li>
            <button
              type="button"
              class="pg-slot !gap-1.5 h-32 w-full"
              [class.pg-sel]="worn"
              [attr.aria-pressed]="worn"
              [disabled]="trainer.saving()"
              (click)="choose(style.id)"
              [attr.data-choose-sound-style]="style.id"
            >
              <img [ngSrc]="style.tape" alt="" width="32" height="32" class="pg-pixel h-16 w-16" />
              <span>{{ style.name }}</span>
              <small>{{ (worn ? 'shop.inUse' : 'shop.owned') | translate }}</small>
            </button>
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
          [queryParams]="{ section: 'music' }"
          data-music-shop
        >
          <app-pg-icon name="shop" [size]="18" />
          {{ 'settings.toMusicShop' | translate }}
        </a>
      </div>
    </section>
  `,
  host: { class: 'block' },
})
export class SoundStyleSettingsComponent {
  protected readonly trainer = inject(TrainerStore);
  private readonly inventory = inject(InventoryStore);
  private readonly language = inject(LanguageService).language;

  /** Aventura, which everybody has, and the packs bought */
  protected readonly owned = computed(() =>
    SOUND_STYLES.filter(
      ({ id, price }) => price === 0 || this.inventory.owns('soundStyle', id),
    ).map(({ id, name }) => ({ id, name: name[this.language()], tape: soundStyleTape(id) })),
  );

  constructor() {
    // To know which packs have been bought
    this.inventory.show();
    this.trainer.dismissError();
  }

  protected choose(id: SoundStyleId): void {
    if (id !== this.trainer.soundStyleId()) {
      void this.trainer.change({ soundStyle: id });
    }
  }
}
