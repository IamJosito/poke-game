import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  ViewEncapsulation,
} from '@angular/core';
import { HallOfFameEntry } from '../models/gym.model';
import { MiniSpriteComponent } from '../shared/Friends/Trades/mini-sprite';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TrainerStore } from '../store/trainer.store';
import { trainerSpriteName, trainerSpriteUrl } from '../transformer/trainer.transformer';
import { LEAGUE_SCENE } from './trainer-presentation';

type Place = readonly [left: number, bottom: number];

/** Where the middle of each Pokémon goes: across, in percentages of the scene, and up, in pixels */
const PLACES: Record<'wide' | 'phone', readonly Place[]> = {
  wide: [
    [14, 64],
    [28, 40],
    [42.5, 64],
    [60, 64],
    [74.5, 40],
    [87.5, 64],
  ],
  phone: [
    [30, 100],
    [50, 104],
    [71, 100],
    [24, 40],
    [47, 34],
    [77, 40],
  ],
};

/** The Champion was beaten: the trainer and the team that enter the Hall of Fame, over the whole scene */
@Component({
  selector: 'app-league-victory',
  template: `
    <div [class]="'bt-caught bt-hall ' + scene" data-hall>
      <span class="pg-rays" aria-hidden="true"></span>
      <img
        class="bt-hall-trainer pg-pixel"
        [src]="sprite().url"
        [alt]="sprite().name"
        width="80"
        height="80"
      />
      @for (member of members(); track $index) {
        <app-mini-sprite
          class="bt-hall-mon"
          [style.left.%]="member.left"
          [style.bottom.px]="member.bottom"
          [style.animation-delay.ms]="$index * 120"
          [pokemonId]="member.pokemonId"
          [shiny]="member.shiny"
          [size]="phone() ? 96 : 160"
        />
      }
      <span
        class="pg-tag pg-gold absolute left-1/2 top-3.5 z-[3] -translate-x-1/2 font-extrabold shadow-[0_4px_0_#8a5a05] [padding:5px_20px]"
        [class]="phone() ? 'text-[18px]' : 'text-[22px]'"
        data-stamp
        >{{ 'league.youAreChampion' | translate }}</span
      >
    </div>
  `,
  styleUrl: './league-victory.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MiniSpriteComponent, TranslatePipe],
  host: { class: 'contents' },
})
export class LeagueVictoryComponent {
  private readonly trainer = inject(TrainerStore);

  /** The team as it was when it won */
  readonly team = input.required<HallOfFameEntry['team']>();
  readonly phone = input(false);

  protected readonly scene = LEAGUE_SCENE;
  protected readonly sprite = computed(() => {
    const id = this.trainer.spriteId();
    return { url: trainerSpriteUrl(id), name: trainerSpriteName(id) };
  });
  protected readonly members = computed(() => {
    const places = PLACES[this.phone() ? 'phone' : 'wide'];
    return this.team().map((member, index) => {
      const [left, bottom] = places[index];
      return { ...member, left, bottom };
    });
  });
}
