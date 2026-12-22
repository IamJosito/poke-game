import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The height of the crack at each step along the bar, from the drawing of the design */
const HEIGHTS = [11, 15, 18, 12, 18, 14, 8, 4, 10, 6, 4, 4, 4, 8, 14, 8, 14, 10, 4, 4, 4, 8, 4, 4];
const STEP = 12.5;
const POINTS = Array.from({ length: 49 }, (_, index) => [
  index * STEP,
  HEIGHTS[index % HEIGHTS.length],
]);
/** Small cracks that leave the main one at some of its points: up from the high ones, down from the low */
const BRANCHES = POINTS.filter((_, index) => index % 2 === 0 && index > 0)
  .map(([x, y]) => `M${x} ${y}l4 ${y < 11 ? 7 : -7}`)
  .join('');

/** The wall over the rock, whose crack tells how close the mine is to falling */
@Component({
  selector: 'app-rock-crack',
  templateUrl: './rock-crack.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'absolute inset-0 block' },
})
export class RockCrackComponent {
  /** From 0 to 100: how far the crack has gone */
  readonly reached = input.required<number>();

  protected readonly points = POINTS.map((point) => point.join(',')).join(' ');
  protected readonly branches = BRANCHES;
}
