import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { heldItem, heldItemIconUrl } from '../../catalog/held-items';
import { PgIconComponent } from '../PgIcon/pg-icon';

/** Pixels a side of the usual icons, which are pixel art; the newest ones are bigger pictures */
const PIXEL_ART = 40;

/**
 * Decorative icon of an item to hold, always `size` pixels a side whatever its picture measures.
 * A generic one takes its place when there is no picture or it does not load.
 */
@Component({
  selector: 'app-held-item-icon',
  template: `
    @if (source(); as source) {
      <img
        #picture
        [src]="source"
        alt=""
        loading="lazy"
        class="h-full w-full object-contain"
        [class.pg-pixel]="pixels()"
        (load)="pixels.set(picture.naturalWidth <= pixelArt)"
        (error)="failed.set(true)"
      />
    } @else {
      <app-pg-icon name="gift" [size]="size() * 0.6" data-generic />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent],
  host: {
    class: 'flex shrink-0 items-center justify-center',
    'aria-hidden': 'true',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
  },
})
export class HeldItemIconComponent {
  readonly id = input.required<string>();
  readonly size = input.required<number>();

  protected readonly pixelArt = PIXEL_ART;
  protected readonly pixels = signal(true);
  private readonly wanted = computed(() => {
    const item = heldItem(this.id());
    return item && heldItemIconUrl(item);
  });
  /** The picture did not load; forgotten with another item */
  protected readonly failed = linkedSignal({ source: this.wanted, computation: () => false });
  protected readonly source = computed(() => (this.failed() ? null : this.wanted()));
}
