import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MotionStore } from '../../../store/motion.store';

/**
 * An apricorn tree on its mound of earth, in pixel art: the animated picture of its colour once
 * its apricorn has grown, the animated bare tree until then. Reduced motion gets the first frame
 */
@Component({
  selector: 'app-bonguri-tree',
  template: `
    <svg
      viewBox="0 0 26 10"
      shape-rendering="crispEdges"
      aria-hidden="true"
      class="absolute bottom-[-8%] left-[-15%] w-[130%]"
      data-mound
    >
      <path
        d="M9 0h8v1h5v1h2v1h1v1h1v2h-1v1h-2v1h-2v1h-5v1h-8v-1h-5v-1h-2v-1h-2v-1h-1v-2h1v-1h1v-1h2v-1h5z"
        fill="#4a3522"
      />
      <path d="M9 1h8v1h5v1h2v1h1v2h-1v1h-2v1h-18v-1h-2v-1h-1v-2h1v-1h2v-1h5z" fill="#8f6e47" />
      <path d="M10 1h6v1h-6zM4 2h3v1h-3zM8 2h8v1h-8z" fill="#b08a5c" />
      <path d="M4 7h18v1h-18zM9 8h8v1h-8z" fill="#6b4e31" />
    </svg>
    <picture class="relative block aspect-[23/32] w-full">
      <source
        [attr.media]="motion.stillMedia()"
        [attr.srcset]="'assets/apricorn/' + picture() + '.png'"
      />
      <img
        [src]="'assets/apricorn/' + picture() + (ripe() ? '-no-bg.gif' : '.gif')"
        alt=""
        width="75"
        height="104"
        class="h-full w-full [image-rendering:pixelated]"
      />
    </picture>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block' },
})
export class BonguriTreeComponent {
  protected readonly motion = inject(MotionStore);
  readonly itemId = input.required<string>();
  readonly ripe = input(false);

  protected readonly picture = computed(() => (this.ripe() ? this.itemId() : 'bare-tree'));
}
