import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { HELD_ITEM_FILTERS, HeldItemFilter } from '../../catalog/held-items';
import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** The families of the items to hold: in one line that scrolls on phones, and all in sight elsewhere */
@Component({
  selector: 'app-held-item-filters',
  template: `
    <div class="pg-chips md:flex-wrap" role="group" [attr.aria-label]="'bag.filters' | translate">
      <!-- A filter of its own, before the families -->
      <ng-content />
      @for (option of options(); track option.id) {
        <button
          type="button"
          class="pg-chip shrink-0 max-md:!min-h-11"
          [attr.aria-pressed]="filter() === option.id"
          (click)="filter.set(option.id)"
          [attr.data-filter]="option.id"
        >
          {{ option.label }}
        </button>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'block shrink-0' },
})
export class HeldItemFiltersComponent {
  private readonly language = inject(LanguageService);

  /** The berries have a section of their own in the bag */
  readonly berries = input(false);
  /** The rare ones are not sold in the shop */
  readonly rare = input(true);
  /** Those that only change what a battle gives */
  readonly rewards = input(true);
  /** `null` while something else decides what shows, as a search */
  readonly filter = model<HeldItemFilter | null>('all');

  protected readonly options = computed(() =>
    HELD_ITEM_FILTERS.filter(
      (id) =>
        (this.berries() || id !== 'berries') &&
        (this.rare() || id !== 'rare') &&
        (this.rewards() || id !== 'rewards'),
    ).map((id) => ({
      id,
      label: this.language.translate(`heldItemFilters.${id}`),
    })),
  );
}
