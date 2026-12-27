import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { GymLeader } from '../../models/trainer.model';
import { typeColor } from '../TypeLabel/type-style';
import { LeaderSpriteComponent } from './leader-sprite';

/** How big the sprite is in a circle of one pixel, so only the upper half of the leader fits */
const ZOOM = 0.0219;

/** The face of a gym leader in a circle of the colour of their type */
@Component({
  selector: 'app-leader-avatar',
  template: `<app-leader-sprite class="mt-[3px]" [leader]="leader()" [scale]="size() * zoom" />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LeaderSpriteComponent],
  host: {
    class: 'pg-ava leading-[0]',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
    '[style.background]':
      "'linear-gradient(180deg, color-mix(in srgb, ' + color() + ' 78%, #fff), ' + color() + ')'",
    '[style.border-color]': "'color-mix(in srgb, ' + color() + ' 45%, #fff)'",
    '[style.filter]': "off() ? 'grayscale(0.85) brightness(0.72)' : null",
  },
})
export class LeaderAvatarComponent {
  readonly leader = input.required<GymLeader>();
  readonly size = input(44);
  /** They cannot be fought yet */
  readonly off = input(false);

  protected readonly zoom = ZOOM;
  protected readonly color = computed(() => typeColor(this.leader().type));
}
