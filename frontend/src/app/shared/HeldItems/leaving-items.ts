import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { PokemonCopy } from '../../models/capture.model';
import { BoldTextComponent } from '../BoldText/bold-text';
import { HeldItemIconComponent } from './held-item-icon';
import { HeldItemNames } from './held-item-names';

/** Items named one by one before only counting the rest */
const NAMED = 3;

/**
 * Warns that the items of the Pokémon about to leave, released or sent to a friend, go back to
 * the bag. Nothing when none of them holds one.
 */
@Component({
  selector: 'app-leaving-items',
  template: `
    @if (items(); as items) {
      <div class="pg-well flex min-h-[58px] shrink-0 items-center gap-3 !py-1.5" data-leaving-items>
        <app-held-item-icon [id]="items[0]" [size]="40" />
        <app-bold-text
          class="min-w-0 flex-1 text-sm leading-[1.3]"
          [key]="text().key"
          [params]="text().params"
        />
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BoldTextComponent, HeldItemIconComponent],
  host: { class: 'block shrink-0 empty:hidden' },
})
export class LeavingItemsComponent {
  private readonly names = inject(HeldItemNames);

  readonly copies = input.required<readonly PokemonCopy[]>();
  /** Whether a friend gets them, instead of being released */
  readonly travels = input(false);

  protected readonly items = computed(() => {
    const items = this.copies().flatMap(({ heldItem }) => heldItem ?? []);
    return items.length ? items : null;
  });

  protected readonly text = computed(
    (): { key: TranslationKey; params: Record<string, string | number> } => {
      const items = this.items() ?? [];
      // Never «and 1 more»: it is named too
      const named = items.length > NAMED + 1 ? NAMED : items.length;
      const item = items
        .slice(0, named)
        .map((id) => this.names.item(id))
        .join(', ');
      const params = { item, count: items.length - named };
      if (this.travels()) {
        return { key: 'heldItems.travel', params };
      }
      if (this.copies().length === 1) {
        return { key: 'heldItems.release', params };
      }
      return { key: params.count > 0 ? 'heldItems.releaseMore' : 'heldItems.releaseMany', params };
    },
  );
}
