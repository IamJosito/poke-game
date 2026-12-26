import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { GameArtComponent } from '../Arcade/GameArt/game-art';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { BattleStore } from '../store/battle.store';
import { BattleRaresComponent } from './battle-rares';

/** The way into the story battles, from the tall grass: only for an account with a team */
@Component({
  selector: 'app-battle-entry',
  templateUrl: './battle-entry.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PgIconComponent, GameArtComponent, BattleRaresComponent],
  host: { class: 'block' },
})
export class BattleEntryComponent {
  protected readonly store = inject(BattleStore);
  private readonly router = inject(Router);

  /** The rare item pending to choose is on screen */
  protected readonly choosing = signal(false);

  constructor() {
    this.store.loadTeam();
    effect(() => {
      this.store.loggedIn();
      untracked(() => void this.store.loadRare());
    });
  }

  protected go(): void {
    void this.router.navigate(['/battle'], { queryParams: { mode: 'story' } });
  }
}
