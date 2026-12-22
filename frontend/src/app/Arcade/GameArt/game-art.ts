import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Minigame } from '../../Minigames/wild-encounter';
import { spriteUrl } from '../../transformer/pokemon.transformer';

/** The one on the player's side is seen from behind, as in a battle */
const BACK_SPRITES_URL =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/back';

/** The picture that tells a minigame apart: how it is played, with the scenes and sprites of the app */
@Component({
  selector: 'app-game-art',
  templateUrl: './game-art.html',
  styleUrl: './game-art.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
})
export class GameArtComponent {
  readonly game = input.required<Minigame>();

  protected readonly pikachu = spriteUrl(25);
  protected readonly diglett = spriteUrl(50);
  protected readonly voltorb = spriteUrl(100);
  protected readonly rival = spriteUrl(9);
  protected readonly own = `${BACK_SPRITES_URL}/6.png`;
  protected readonly lights = ['#cf2a41', '#f6c532', '#3f7be0', '#22b862'];
}
