import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { PokemonCopy } from '../../models/capture.model';
import { MiniSpriteComponent } from '../Friends/Trades/mini-sprite';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { HeldItemIconComponent } from './held-item-icon';
import { HeldItemNames } from './held-item-names';

/**
 * What goes inside the slot of an item to hold, in any list of them: its icon and its name, who
 * holds it, a star when it is rare, how many there are and why it cannot be chosen.
 */
@Component({
  selector: 'app-held-item-slot',
  template: `
    @if (holder(); as copy) {
      <span
        class="pg-tl flex h-[26px] w-[26px] items-center justify-center overflow-hidden rounded-full border-2 border-[var(--ctrl)] bg-[var(--card2)]"
        [title]="'heldItems.heldByName' | translate: { holder: names.pokemon(copy) }"
        data-holder
      >
        <app-mini-sprite [pokemonId]="copy.pokemonId" [shiny]="!!copy.shiny" [size]="20" />
      </span>
    }
    <app-held-item-icon [id]="id()" [size]="iconSize()" [style.opacity]="reason() ? 0.42 : null" />
    <span
      class="line-clamp-2 flex w-full items-center justify-center text-center leading-[1.1] [overflow-wrap:anywhere]"
      [style.height.px]="reason() ? 20 : 34"
      data-item-name
      >{{ name() }}</span
    >
    @if (reason(); as reason) {
      <small class="leading-[14px]" data-reason>{{ reason }}</small>
    }
    @if (quantity() !== null) {
      <span class="pg-tr tabular-nums" data-item-quantity>×{{ quantity() }}</span>
    } @else if (names.isRare(id())) {
      <span class="pg-tr text-[#6a45c6]" [title]="'heldItems.rare' | translate" data-rare>
        <app-pg-icon class="[&_path]:fill-current" name="star" [size]="13" />
      </span>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HeldItemIconComponent, MiniSpriteComponent, PgIconComponent, TranslatePipe],
  // The slot around it is what places the corners
  host: { class: 'contents' },
})
export class HeldItemSlotComponent {
  protected readonly names = inject(HeldItemNames);

  readonly id = input.required<string>();
  readonly iconSize = input(44);
  readonly holder = input<PokemonCopy | null>(null);
  /** Only for berries: there is one of each of the others */
  readonly quantity = input<number | null>(null);
  /** Why it cannot be chosen */
  readonly reason = input<string | null>(null);

  protected readonly name = computed(() => this.names.item(this.id()));
}
