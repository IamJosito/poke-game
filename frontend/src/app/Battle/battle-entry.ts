import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { GameArtComponent } from '../Arcade/GameArt/game-art';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { BattleStore } from '../store/battle.store';

/** The way into the story battles, from the tall grass: only for an account with a team */
@Component({
  selector: 'app-battle-entry',
  templateUrl: './battle-entry.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PgIconComponent, GameArtComponent],
  host: { class: 'block' },
})
export class BattleEntryComponent {
  protected readonly store = inject(BattleStore);
  private readonly router = inject(Router);

  constructor() {
    this.store.loadTeam();
  }

  protected go(): void {
    void this.router.navigate(['/battle'], { queryParams: { mode: 'story' } });
  }
}
