import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RivalFace } from '../../models/trainer.model';
import { rivalSpriteUrl } from '../../Trainer/catalog/rivals';

const SPRITE_SIDE = 80;

/** A gym leader or someone of the league, `scale` times as big as their sprite and without the empty margin around them */
@Component({
  selector: 'app-leader-sprite',
  template: `
    <img
      [src]="url()"
      alt=""
      width="80"
      height="80"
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
export class LeaderSpriteComponent {
  readonly leader = input.required<RivalFace>();
  readonly scale = input(1);

  protected readonly url = computed(() => rivalSpriteUrl(this.leader().sprite));
  protected readonly crop = computed(() => {
    const px = (value: number) => Math.round(value * this.scale() * 10) / 10;
    const [left, top, width, height] = this.leader().box;
    return {
      width: px(width),
      height: px(height),
      side: px(SPRITE_SIDE),
      move: `translate(${-px(left)}px, ${-px(top)}px)`,
    };
  });
}
