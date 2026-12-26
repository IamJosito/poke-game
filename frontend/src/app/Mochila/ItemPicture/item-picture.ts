import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { PickaxeIconComponent } from '../../shared/PickaxeIcon/pickaxe-icon';
import { PokeBallComponent } from '../../shared/PokeBall/poke-ball';
import { workshopItemImage } from '../../Workshop/workshop-items';

/** What an item is */
export type PictureKind =
  'ball' | 'berry' | 'object' | 'card-style' | 'theme' | 'material' | 'recipe' | 'pickaxe';

/**
 * Decorative picture of an item, as big as the box it is in: the sprite of PokeAPI for a ball or
 * a berry, a card for a card design and the colour of its sky for a theme. Materials and recipe
 * items have theirs found by their id, with a generic one for a picture that does not load
 */
@Component({
  selector: 'app-item-picture',
  template: `
    @if (source(); as source) {
      <img
        [ngSrc]="source"
        alt=""
        width="40"
        height="40"
        class="h-full w-full object-contain [image-rendering:pixelated]"
        (error)="failed.set(true)"
      />
    } @else if (kind() === 'pickaxe') {
      <app-pickaxe-icon class="h-full w-full" [pickaxe]="$any(id())" />
    } @else if (kind() === 'theme') {
      <span
        class="block h-4/5 w-4/5 rounded-full border-2 border-[var(--edge)] bg-pg-bg"
        [attr.data-theme]="id()"
      ></span>
    } @else if (kind() === 'card-style') {
      <app-pg-icon name="card" [size]="36" />
    } @else if (['material', 'recipe', 'object'].includes(kind())) {
      <!-- A crate, for what is without its picture -->
      <app-pg-icon name="gift" [size]="30" data-generic />
    } @else {
      <app-poke-ball class="h-4/5 w-4/5" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, NgOptimizedImage, PokeBallComponent, PickaxeIconComponent],
  host: { class: 'flex h-full w-full items-center justify-center', 'aria-hidden': 'true' },
})
export class ItemPictureComponent {
  readonly kind = input.required<PictureKind>();
  readonly id = input.required<string>();
  readonly image = input<string | null>(null);

  private readonly wanted = computed(() => {
    const kind = this.kind();
    return kind === 'material' || kind === 'recipe' ? workshopItemImage(this.id()) : this.image();
  });
  /** The picture did not load; forgotten with another one */
  protected readonly failed = linkedSignal({ source: this.wanted, computation: () => false });
  protected readonly source = computed(() => (this.failed() ? null : this.wanted()));
}
