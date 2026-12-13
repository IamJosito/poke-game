import { faIdCard } from '@fortawesome/free-solid-svg-icons/faIdCard';
import { faCube } from '@fortawesome/free-solid-svg-icons/faCube';
import { IconComponent } from '../../shared/Icon/icon';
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
      <app-icon [icon]="icons.card" class="h-full w-full text-dex-ink" />
    } @else if (kind() === 'material' || kind() === 'recipe') {
      <!-- A crate, for a material or a recipe without its picture -->
      <app-icon [icon]="icons.crate" class="h-4/5 w-4/5 text-dex-ink" data-generic />
    } @else {
      <app-poke-ball class="h-4/5 w-4/5" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, NgOptimizedImage, PokeBallComponent, PickaxeIconComponent],
  host: { class: 'flex h-full w-full items-center justify-center', 'aria-hidden': 'true' },
})
export class ItemPictureComponent {
  protected readonly icons = { card: faIdCard, crate: faCube };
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
