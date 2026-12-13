import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Minigame } from '../../Minigames/wild-encounter';

/** The drawing that tells a minigame apart on its card of the arcade */
@Component({
  selector: 'app-game-art',
  templateUrl: './game-art.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full w-full' },
})
export class GameArtComponent {
  readonly game = input.required<Minigame>();
}
