import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { shinySpriteUrl, spriteUrl } from '../../../transformer/pokemon.transformer';
import { SPRITE_BOXES } from './sprite-boxes';

const SPRITE_SIDE = 96;
/** The widest ones, like Haunter, are a bit less tall so they still fit in their place */
const WIDEST = 1.27;

/** A Pokémon `size` pixels tall, without the empty margin that its sprite has around it */
@Component({
  selector: 'app-mini-sprite',
  template: `
    <span
      class="block shrink-0 overflow-hidden"
      [style.width.px]="crop().width"
      [style.height.px]="crop().height"
    >
      <img
        [ngSrc]="url()"
        alt=""
        width="96"
        height="96"
        class="pg-pixel pointer-events-none max-w-none"
        [style.width.px]="crop().side"
        [style.height.px]="crop().side"
        [style.transform]="crop().move"
      />
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage],
  host: {
    class: 'flex shrink-0 items-center justify-center',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
  },
})
export class MiniSpriteComponent {
  readonly pokemonId = input.required<number>();
  readonly shiny = input(false);
  readonly size = input.required<number>();

  protected readonly crop = computed(() => {
    const [left, top, width, height] = SPRITE_BOXES[this.pokemonId() - 1] ?? [
      0,
      0,
      SPRITE_SIDE,
      SPRITE_SIDE,
    ];
    const scale = Math.min(this.size() / height, (this.size() * WIDEST) / width);
    const px = (value: number) => Math.round(value * scale * 10) / 10;
    return {
      width: px(width),
      height: px(height),
      side: px(SPRITE_SIDE),
      // `NgOptimizedImage` keeps `left` and `top` for itself
      move: `translate(${-px(left)}px, ${-px(top)}px)`,
    };
  });
  protected readonly url = computed(() =>
    this.shiny() ? shinySpriteUrl(this.pokemonId()) : spriteUrl(this.pokemonId()),
  );
}
