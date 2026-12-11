import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The picture of what was chosen in a selector. Its room is kept from the start, so choosing
 * something does not move the rest of the page.
 */
@Component({
  selector: 'app-preview-slot',
  template: `
    <div
      class="flex h-28 w-28 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-white/60 bg-white/10"
      data-preview-slot
    >
      @if (src(); as source) {
        <img
          [ngSrc]="source"
          [alt]="alt()"
          width="96"
          height="96"
          class="h-24 w-24 object-contain [image-rendering:pixelated]"
        />
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage],
})
export class PreviewSlotComponent {
  /** Nothing chosen yet: the slot is shown empty */
  readonly src = input<string | null>(null);
  readonly alt = input('');
}
