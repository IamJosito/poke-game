import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { AuthStore } from '../store/auth.store';
import { WildEncounterComponent } from './WildEncounter/wild-encounter';

@Component({
  selector: 'app-minigames',
  templateUrl: './minigames.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ScreenComponent, WildEncounterComponent],
})
export class MinigamesComponent {
  protected readonly authStore = inject(AuthStore);
  protected readonly upcoming = [
    { name: 'Shrinking circle', description: 'Throw the ball when the circle is at its smallest.' },
    { name: 'Memory sequence', description: 'Repeat a sequence that keeps growing.' },
    { name: 'Reflexes', description: 'React before the Pokémon runs away.' },
  ];
}
