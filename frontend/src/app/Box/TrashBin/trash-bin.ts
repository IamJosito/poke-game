import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Bin of the Box, red with a Poké Ball on it. Its lid lifts when a Pokémon is held over it, and it
 * turns dark when what is held cannot go in.
 */
@Component({
  selector: 'app-trash-bin',
  templateUrl: './trash-bin.html',
  // In the colours of the theme
  styles: `
    .red {
      fill: rgb(var(--dex-red));
    }
    .ink {
      fill: rgb(var(--dex-ink));
    }
    .ink-line {
      stroke: rgb(var(--dex-ink));
    }
    .lid {
      transform-box: view-box;
      transform-origin: 5px 8px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrashBinComponent {
  readonly open = input(false);
  /** What is held over it is protected */
  readonly refusing = input(false);
}
