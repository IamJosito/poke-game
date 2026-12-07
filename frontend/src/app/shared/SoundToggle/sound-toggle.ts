import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { SoundService } from '../../sound/sound.service';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Speaker with sound waves, crossed out while muted */
const ICONS = {
  on: 'M4 9v6h4l5 4V5L8 9H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11',
  off: 'M4 9v6h4l5 4V5L8 9H4zM16 9l5 6M21 9l-5 6',
};

/**
 * Mutes or unmutes every sound of the game. It is a round button that floats over the page, or
 * an option with its label when it goes inside the menu.
 */
@Component({
  selector: 'app-sound-toggle',
  templateUrl: './sound-toggle.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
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
