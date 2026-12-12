import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { PokeBallComponent } from '../../shared/PokeBall/poke-ball';

/** What an item of the bag is */
export type PictureKind = 'ball' | 'berry' | 'card-style' | 'theme';

/**
 * Decorative picture of an item, as big as the box it is in: the sprite of PokeAPI for a ball or
 * a berry, a card for a card design and the colour of its sky for a theme
 */
@Component({
  selector: 'app-item-picture',
  template: `
    @if (image(); as source) {
      <img
        [ngSrc]="source"
        alt=""
        width="40"
        height="40"
        class="h-full w-full object-contain [image-rendering:pixelated]"
      />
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
    } @else {
      <app-poke-ball class="h-4/5 w-4/5" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, PokeBallComponent],
  host: { class: 'flex h-full w-full items-center justify-center', 'aria-hidden': 'true' },
})
export class ItemPictureComponent {
  readonly kind = input.required<PictureKind>();
  readonly id = input.required<string>();
  readonly image = input<string | null>(null);
}
