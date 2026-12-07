import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TooltipAnchor, tooltipPosition } from '../../../../shared/Tooltip/tooltip-position';
import { TranslatePipe } from '../../../../shared/TranslatePipe/translate.pipe';
import { BallEffect, KINDS } from '../ball-effects';
import { EffectIconComponent } from '../EffectIcon/effect-icon';

export type { TooltipAnchor };

export const TOOLTIP_WIDTH = 232;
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
  protected readonly position = computed(() =>
    tooltipPosition(this.anchor(), TOOLTIP_WIDTH, HEIGHT),
  );
}
