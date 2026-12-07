import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Pixel art bin of the Box, drawn square by square like the sprites. Its lid lifts when a Pokémon is
 * held over it, and it turns red when what is held cannot go in.
 */
@Component({
  selector: 'app-trash-bin',
  templateUrl: './trash-bin.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrashBinComponent {
  readonly open = input(false);
  /** What is held over it is protected */
  readonly refusing = input(false);
}
