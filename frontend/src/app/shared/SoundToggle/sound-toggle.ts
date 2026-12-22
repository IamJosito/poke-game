import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SoundService } from '../../sound/sound.service';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Mutes or unmutes every sound of the game: the round button of the title bar */
@Component({
  selector: 'app-sound-toggle',
  templateUrl: './sound-toggle.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe],
})
export class SoundToggleComponent {
  private readonly sound = inject(SoundService);
  protected readonly muted = () => this.sound.settings().muted;

  protected toggle(): void {
    const muted = !this.muted();
    this.sound.update({ muted });
    // The click of the button is only heard when the sound comes back
    this.sound.play('select');
  }
}
