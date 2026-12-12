import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * An apricorn tree on its mound of earth, in pixel art: the animated picture of its colour once
 * its apricorn has grown, the bare tree until then. Reduced motion gets the first frame, still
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
    @if (ripe()) {
      <picture class="relative block aspect-[3/4] w-full">
        <source
          media="(prefers-reduced-motion: reduce)"
          [attr.srcset]="'assets/apricorn/' + itemId() + '.png'"
        />
        <img
          [src]="'assets/apricorn/' + itemId() + '-no-bg.gif'"
          alt=""
          width="75"
          height="104"
          class="h-full w-full object-contain object-bottom [image-rendering:pixelated]"
        />
      </picture>
    } @else {
      <svg
        viewBox="0 0 24 32"
        shape-rendering="crispEdges"
        aria-hidden="true"
        class="relative w-full"
        data-bare
      >
        <path d="M9 21h6v8h2v3h-10v-3h2z" fill="#33384a" />
        <path d="M10 22h4v8h2v1h-8v-1h2z" fill="#9a6b3f" />
        <path d="M10 22h1v8h-1z" fill="#c08c57" />
        <path
          d="M7 1h10v2h3v2h2v3h1v9h-1v3h-2v2h-3v1h-10v-1h-3v-2h-2v-3h-1v-9h1v-3h2v-2h3z"
          fill="#33384a"
        />
        <path
          d="M8 2h8v2h3v2h2v3h1v7h-1v3h-2v2h-3v1h-8v-1h-3v-2h-2v-3h-1v-7h1v-3h2v-2h3z"
          fill="#3fa34d"
        />
        <path d="M8 3h5v1h-5zM5 5h4v1h-4zM4 7h2v3h-2z" fill="#7fd05a" />
        <path d="M17 17h4v2h-2v2h-3v1h-8v-1h5v-1h3v-1h1z" fill="#2c7a3d" />
      </svg>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block' },
})
export class BonguriTreeComponent {
  readonly itemId = input.required<string>();
  readonly ripe = input(false);
}
