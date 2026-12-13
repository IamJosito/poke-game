import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The wall over the rock, whose crack tells how close the mine is to falling */
@Component({
  selector: 'app-rock-crack',
  templateUrl: './rock-crack.html',
  styles: `
    .rock-texture {
      background-image:
        radial-gradient(rgb(0 0 0 / 0.2) 1.5px, transparent 2px),
        radial-gradient(rgb(255 255 255 / 0.09) 1.5px, transparent 2px),
        linear-gradient(
          95deg,
          transparent 0 30%,
          rgb(0 0 0 / 0.12) 31% 32%,
          transparent 33% 70%,
          rgb(255 255 255 / 0.06) 71% 72%,
          transparent 73%
        );
      background-position:
        0 0,
        7px 9px,
        0 0;
      background-size:
        14px 14px,
        18px 18px,
        100% 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'absolute inset-0 block' },
})
export class RockCrackComponent {
  /** From 0 to 100: how far the crack has gone */
  readonly reached = input.required<number>();
}
