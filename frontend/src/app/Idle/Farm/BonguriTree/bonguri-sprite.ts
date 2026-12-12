import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { apricornColors } from './bonguri-art';

/** An apricorn in pixel art, 8 by 8, as big as the box it is in */
@Component({
  selector: 'app-bonguri-sprite',
  template: `
    <svg
      viewBox="0 0 8 8"
      shape-rendering="crispEdges"
      aria-hidden="true"
      class="h-full w-full"
      [attr.data-apricorn]="itemId()"
    >
      <path
        d="M2 0h4v1h-4zM1 1h1v1h-1zM6 1h1v1h-1zM0 2h1v4h-1zM7 2h1v4h-1zM1 6h1v1h-1zM6 6h1v1h-1zM2 7h4v1h-4z"
        fill="#363e4c"
      />
      <path d="M2 1h4v1h1v4h-1v1h-4v-1h-1v-4h1z" [attr.fill]="colors()[0]" />
      <path d="M2 3h4v3h-4z" [attr.fill]="colors()[1]" />
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class BonguriSpriteComponent {
  readonly itemId = input.required<string>();
  protected readonly colors = computed(() => apricornColors(this.itemId()));
}
