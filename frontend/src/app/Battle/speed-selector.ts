import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { BATTLE_SPEEDS, BattleStore } from '../store/battle.store';

/** How fast the battle is played, which is kept for the next ones */
@Component({
  selector: 'app-speed-selector',
  templateUrl: './speed-selector.html',
  styleUrl: './speed-selector.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
})
export class SpeedSelectorComponent {
  protected readonly store = inject(BattleStore);
  protected readonly speeds = BATTLE_SPEEDS;
}
