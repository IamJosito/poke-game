import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { PickaxeIconComponent } from '../../shared/PickaxeIcon/pickaxe-icon';
import { PokeBallComponent } from '../../shared/PokeBall/poke-ball';
import { workshopItemImage } from '../../Workshop/workshop-items';

/** What an item is */
export type PictureKind =
  'ball' | 'berry' | 'card-style' | 'theme' | 'material' | 'recipe' | 'pickaxe';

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
        class="block h-4/5 w-4/5 rounded-full border-2 border-gray-900 bg-dex-sky"
        [attr.data-theme]="id()"
      ></span>
    } @else if (kind() === 'card-style') {
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        class="h-full w-full fill-none stroke-dex-ink stroke-2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path
          d="M5 5h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM9 9a2 2 0 100 4 2 2 0 000-4zM6 17c.5-2.5 5.5-2.5 6 0M14 10h4M14 14h3"
        />
      </svg>
    } @else if (kind() === 'material' || kind() === 'recipe') {
      <!-- A crate, for a material or a recipe without its picture -->
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        class="h-4/5 w-4/5 fill-none stroke-dex-ink stroke-2"
        stroke-linecap="round"
        stroke-linejoin="round"
        data-generic
      >
        <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM4 7.5l8 4.5 8-4.5M12 12v9" />
      </svg>
    } @else {
      <app-poke-ball class="h-4/5 w-4/5" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, PokeBallComponent, PickaxeIconComponent],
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
