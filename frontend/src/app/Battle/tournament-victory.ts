import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  ViewEncapsulation,
} from '@angular/core';
import { BattleMember } from '../models/battle.model';
import { MiniSpriteComponent } from '../shared/Friends/Trades/mini-sprite';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TOURNAMENT_SCENE } from './trainer-presentation';

type Place = readonly [left: number, bottom: number];

/** Where the middle of each Pokémon goes: across, in percentages of the scene, and up, in pixels */
const PLACES: Record<'wide' | 'phone', readonly Place[]> = {
  wide: [
    [11.5, 90],
    [24.5, 34],
    [37.5, 90],
    [67.5, 90],
    [79, 34],
    [90.5, 90],
  ],
  phone: [
    [18, 130],
    [78, 130],
    [22, 54],
    [77, 54],
    [34, 16],
    [64, 16],
  ],
};

/** The tournament was won: the trophy between the team lent, over the whole scene */
@Component({
  selector: 'app-tournament-victory',
  template: `
    <div [class]="'bt-caught bt-cup ' + scene" data-cup>
      <span class="pg-rays" aria-hidden="true"></span>
      @for (member of members(); track $index) {
        <app-mini-sprite
          class="bt-cup-mon"
          [style.left.%]="member.left"
          [style.bottom.px]="member.bottom"
          [style.animation-delay.ms]="$index * 120"
          [pokemonId]="member.pokemonId"
          [shiny]="member.shiny"
          [size]="phone() ? 104 : 146"
        />
      }
      <span class="bt-cup-trophy">
        <img
          class="pg-pixel pg-flota"
          src="/assets/ui/sprites/trofeo.png"
          [alt]="'tournament.trophy' | translate"
          width="96"
          height="96"
        />
      </span>
      <span
        class="pg-tag pg-gold absolute left-1/2 top-4 z-[3] -translate-x-1/2 whitespace-nowrap font-extrabold shadow-[0_4px_0_#8a5a05] [padding:5px_20px]"
        [class]="phone() ? 'text-[18px]' : 'text-[22px]'"
        data-stamp
        >{{ 'tournament.youWon' | translate }}</span
      >
    </div>
  `,
  styleUrl: './tournament-victory.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MiniSpriteComponent, TranslatePipe],
  host: { class: 'contents' },
})
export class TournamentVictoryComponent {
  readonly team = input.required<BattleMember[]>();
  readonly phone = input(false);

  protected readonly scene = TOURNAMENT_SCENE;
  protected readonly members = computed(() => {
    const places = PLACES[this.phone() ? 'phone' : 'wide'];
    return this.team().map(({ pokemonId, shiny }, index) => {
      const [left, bottom] = places[index];
      return { pokemonId, shiny, left, bottom };
    });
  });
}
