import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { HARD_LEVEL, League } from '../models/gym.model';
import { LeaderSpriteComponent } from '../shared/LeaderSprite/leader-sprite';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { leagueFace } from '../Trainer/catalog/rivals';

/** Who stands for all of them until the rivals are drawn */
const SOMEONE = { id: 'cynthia', region: 'sinnoh', type: null, champion: true };

/** Whoever comes next in the league, or one of its Champions when nobody has been drawn */
function faceOfLeague({ run }: League) {
  return leagueFace(run?.rivals[run.wins] ?? SOMEONE);
}

/** The Elite Four and the Champion, how far the player is and, inside, the button to go on */
@Component({
  selector: 'app-league-card',
  templateUrl: './league-card.html',
  styleUrl: './leaders.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LeaderSpriteComponent, NgTemplateOutlet, TranslatePipe],
  host: { class: 'block min-h-0', 'data-league-card': '' },
})
export class LeagueCardComponent {
  readonly league = input.required<League>();
  /** That of the hard mode: there is no level to reach, but one nobody goes over */
  readonly hard = input(false);
  /** What is told over the button */
  readonly text = input('');
  readonly phone = input(false);

  protected readonly cap = HARD_LEVEL;
  protected readonly face = computed(() => faceOfLeague(this.league()));
}

/** What the five battles are like: the top of the card where the team is chosen */
@Component({
  selector: 'app-league-facts',
  template: `
    <div class="pg-scene picture pg-liga relative h-[190px] shrink-0">
      <app-leader-sprite
        class="absolute bottom-3.5 left-1/2 -translate-x-1/2"
        [leader]="face()"
        [scale]="2"
      />
    </div>
    <h2 class="m-0 !text-[21px]">{{ 'gyms.league' | translate }}</h2>
    <div>
      <div class="pg-kv">
        <span>{{ 'gyms.team' | translate }}</span>
        <b>{{ 'league.sixEach' | translate }}</b>
      </div>
      <div class="pg-kv">
        <span>{{ 'league.battles' | translate }}</span>
        <b>{{ 'league.inARow' | translate }}</b>
      </div>
      <div class="pg-kv">
        <span>{{ 'league.recovery' | translate }}</span>
        <b>{{ 'league.betweenBattles' | translate }}</b>
      </div>
      <div class="pg-kv">
        <span>{{ (hard() ? 'gyms.maximum' : 'gyms.minimum') | translate }}</span>
        <b>{{ hard() ? cap : league().requiredLevel }}</b>
      </div>
    </div>
  `,
  styleUrl: './leaders.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LeaderSpriteComponent, TranslatePipe],
  host: { class: 'flex flex-col gap-2.5' },
})
export class LeagueFactsComponent {
  readonly league = input.required<League>();
  /** That of the hard mode: there is no level to reach, but one nobody goes over */
  readonly hard = input(false);

  protected readonly cap = HARD_LEVEL;
  protected readonly face = computed(() => faceOfLeague(this.league()));
}
