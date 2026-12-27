import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SPRITE_BOXES } from '../shared/Friends/Trades/sprite-boxes';
import { shinySpriteUrl, spriteUrl } from '../transformer/pokemon.transformer';

const SPRITE_SIDE = 96;

/** A Pokémon at its own size, `scale` screen pixels for each one of its sprite, without its empty margin */
@Component({
  selector: 'app-starter-sprite',
  template: `
    <img
      [src]="shiny() ? shinyUrl() : url()"
      [alt]="label()"
      class="pg-pixel pointer-events-none max-w-none"
      [style.width.px]="crop().side"
      [style.height.px]="crop().side"
      [style.transform]="crop().move"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block shrink-0 overflow-hidden',
    '[style.width.px]': 'crop().width',
    '[style.height.px]': 'crop().height',
  },
})
export class StarterSpriteComponent {
  readonly pokemonId = input.required<number>();
  readonly scale = input.required<number>();
  readonly shiny = input(false);
  /** What it is, for those who cannot see it; empty when something else says so */
  readonly label = input('');

  protected readonly url = computed(() => spriteUrl(this.pokemonId()));
  protected readonly shinyUrl = computed(() => shinySpriteUrl(this.pokemonId()));
  protected readonly crop = computed(() => {
    const [left, top, width, height] = SPRITE_BOXES[this.pokemonId() - 1];
    const scale = this.scale();
    return {
      width: width * scale,
      height: height * scale,
      side: SPRITE_SIDE * scale,
      move: `translate(${-left * scale}px, ${-top * scale}px)`,
    };
  });
}
