import { faHourglassHalf } from '@fortawesome/free-solid-svg-icons/faHourglassHalf';
import { IconComponent } from '../Icon/icon';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** The most segments a ring is cut into; more uses are shared out among them */
export const RING_SEGMENTS = 10;
/** Degrees between two segments */
const GAP = 12;

/**
 * The icon of a set inside a ring with a segment per use, yellow while it is left and grey once
 * spent. There is no number to see: it is only read out. A set between dates has an hourglass too.
 */
@Component({
  selector: 'app-uses-ring',
  templateUrl: './uses-ring.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, TranslatePipe],
  host: { class: 'relative flex h-20 w-20 shrink-0 items-center justify-center' },
})
export class UsesRingComponent {
  protected readonly hourglass = faHourglassHalf;
  readonly icon = input.required<string>();
  readonly left = input.required<number>();
  readonly total = input.required<number>();
  readonly limited = input(false);

  protected readonly segments = computed(() => {
    const total = this.total();
    const count = Math.min(total, RING_SEGMENTS);
    const lit =
      total > RING_SEGMENTS ? Math.ceil((this.left() * RING_SEGMENTS) / total) : this.left();
    const slice = 360 / count;
    const gap = count > 1 ? GAP : 0;
    return Array.from({ length: count }, (_, index) => ({
      index,
      lit: index < lit,
      dashes: `${slice - gap} ${360 - slice + gap}`,
      rotation: `rotate(${-90 + index * slice + gap / 2} 50 50)`,
    }));
  });
}
