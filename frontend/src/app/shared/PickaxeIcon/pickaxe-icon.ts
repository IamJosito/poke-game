import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PickaxeId } from '../../models/mine.model';

/** The light and the main colour of the head of each pickaxe */
const HEADS: Record<PickaxeId, readonly [string, string]> = {
  wood: ['#cdb79a', '#a47c48'],
  copper: ['#eaba8a', '#d9822b'],
  iron: ['#d0d6de', '#aab4c3'],
  gold: ['#f8dd8d', '#f2c230'],
  diamond: ['#b0eef3', '#6fe0ea'],
  fragment: ['#d7bbf8', '#b784f2'],
};

/** Decorative pixel art of a pickaxe, as big as the box it is in */
@Component({
  selector: 'app-pickaxe-icon',
  template: `
    <svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="h-full w-full">
      <path
        fill="#33384a"
        d="M4 1h8v1H4zM2 2h2v1H2zM12 2h2v1h-2zM1 3h1v2H1zM14 3h1v2h-1zM4 4h3v1H4zM9 4h3v1H9zM0 5h1v3H0zM3 5h1v1H3zM6 5h1v10H6zM9 5h1v10H9zM12 5h1v1h-1zM15 5h1v3h-1zM2 6h1v1H2zM13 6h1v1h-1zM1 7h1v1H1zM14 7h1v1h-1zM6 15h4v1H6z"
      />
      <path [attr.fill]="head()[0]" d="M4 2h2v1H4zM2 3h2v1H2zM2 4h1v1H2z" />
      <path
        [attr.fill]="head()[1]"
        d="M6 2h6v1H6zM4 3h10v1H4zM3 4h1v1H3zM12 4h2v1h-2zM1 5h2v1H1zM13 5h2v1h-2zM1 6h1v1H1zM14 6h1v1h-1z"
      />
      <path fill="#c89b5a" d="M7 4h1v11H7z" />
      <path fill="#8a6a3a" d="M8 4h1v11H8z" />
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', 'aria-hidden': 'true' },
})
export class PickaxeIconComponent {
  readonly pickaxe = input.required<PickaxeId>();

  protected readonly head = computed(() => HEADS[this.pickaxe()]);
}
