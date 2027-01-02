import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  ViewEncapsulation,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Params, RouterLink } from '@angular/router';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/**
 * The frame of a game, the same in the battle and in the minigames: a header, the scene and, under
 * it, a block with the message and the actions. Its measures are fixed, so nothing in it changes
 * size with its content: on a wide screen the scene is 1024 × 476 and the block 148 px; on a phone
 * it takes the whole screen (`100svh` and the safe zones) and the scene is what is left over.
 *
 * Project the end of the header with `frameEnd`, what goes in the scene with `frameScene`, what
 * covers the scene and the block (the end of a round) with `frameOverlay` and the block with the rest.
 */
@Component({
  selector: 'app-game-frame',
  templateUrl: './game-frame.html',
  styleUrl: './game-frame.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, PgIconComponent, TranslatePipe],
  host: { class: 'block' },
})
export class GameFrameComponent {
  readonly heading = input.required<string>();
  /** Under the title, on wide screens only */
  readonly subtitle = input<string | null>(null);
  /** Under the title on a phone, where there is little room */
  readonly phoneSubtitle = input<string | null>(null);
  readonly phone = input(false);
  /** The text under the title of a phone is news, and stands out */
  readonly phoneHighlight = input(false);
  /** Where the round «Back» button of a phone goes */
  readonly backLink = input('/');
  /** What the address of `backLink` asks for */
  readonly backQuery = input<Params>({});
  /** There is no way back, so a phone has no «Back» button */
  readonly noBack = input(false);
  /** On wide screens the round «Back» button is shown too, as the minigames do */
  readonly backButton = input(false);
  /** The «Back» button asks for it with `back` instead of going to `backLink` */
  readonly backAction = input(false);
  readonly back = output<void>();
  /** Background of the scene: `pg-com` (battle), `pg-noc` (night), `pg-dia`, `pg-min` or a zone (`_scene.scss`) */
  readonly scene = input('pg-com');
  /** Where the picture of the scene is held, as a CSS `background-position` */
  readonly scenePosition = input<string | null>(null);
  /** What the scene is, for those who cannot see it */
  readonly label = input<string | null>(null);
}
