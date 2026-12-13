import { faVolumeHigh } from '@fortawesome/free-solid-svg-icons/faVolumeHigh';
import { faVolumeXmark } from '@fortawesome/free-solid-svg-icons/faVolumeXmark';
import { IconComponent } from '../Icon/icon';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { SoundService } from '../../sound/sound.service';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Speaker with sound waves, crossed out while muted */
const ICONS = { on: faVolumeHigh, off: faVolumeXmark };

/**
 * Mutes or unmutes every sound of the game. It is a round button that floats over the page, or
 * an option with its label when it goes inside the menu.
 */
@Component({
  selector: 'app-sound-toggle',
  templateUrl: './sound-toggle.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, TranslatePipe],
})
export class SoundToggleComponent {
  /** An option of the menu instead of the floating button */
  readonly item = input(false);

  private readonly sound = inject(SoundService);
  protected readonly muted = () => this.sound.settings().muted;
  protected readonly icons = ICONS;

  protected toggle(): void {
    const muted = !this.muted();
    this.sound.update({ muted });
    // The click of the button is only heard when the sound comes back
    this.sound.play('select');
  }
}
