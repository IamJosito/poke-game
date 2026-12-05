import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '../../../../shared/TranslatePipe/translate.pipe';
import { BallEffect, KINDS } from '../ball-effects';
import { EffectIconComponent } from '../EffectIcon/effect-icon';

/** Where the pill being explained is, in the viewport */
export type TooltipAnchor = { left: number; top: number; width: number; bottom: number };

export const TOOLTIP_WIDTH = 232;
const MARGIN = 8;
/** Room a tooltip needs to open upwards */
const HEIGHT = 190;

/**
 * Card that explains an effect next to its pill, split like a Poké Ball: the kind on the
 * coloured half and the effect on the white one. It is fixed, so the dialog cannot clip it.
 */
@Component({
  selector: 'app-effect-tooltip',
  templateUrl: './effect-tooltip.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, EffectIconComponent],
  host: {
    role: 'tooltip',
    class: 'pointer-events-none fixed z-[60] block',
    '[class]': 'effect().tint',
    '[style.width.px]': 'width',
    '[style.left.px]': 'position().left',
    '[style.top.px]': 'position().top',
    '[style.transform]': "position().above ? 'translateY(-100%)' : null",
  },
})
export class EffectTooltipComponent {
  readonly effect = input.required<BallEffect>();
  readonly anchor = input.required<TooltipAnchor>();

  protected readonly width = TOOLTIP_WIDTH;
  protected readonly keys = computed(() => KINDS[this.effect().kind]);

  /** Above the pill if it fits, and never past the sides of the screen */
  protected readonly position = computed(() => {
    const { left, top, width, bottom } = this.anchor();
    const middle = left + width / 2;
    const furthest = window.innerWidth - TOOLTIP_WIDTH - MARGIN;
    const start = Math.max(MARGIN, Math.min(furthest, middle - TOOLTIP_WIDTH / 2));
    const above = top > HEIGHT;
    return {
      above,
      left: start,
      top: above ? top - MARGIN : bottom + MARGIN,
      arrow: middle - start,
    };
  });
}
