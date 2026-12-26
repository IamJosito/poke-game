import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  ViewEncapsulation,
} from '@angular/core';
import { BattleMember, SideId } from '../models/battle.model';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { AbilityBannerComponent } from './ability-banner';
import { BattleDirector } from './battle-director';
import { BattleFieldComponent } from './battle-field';
import { BALL_URL, battleSprite } from './battle-view';
import { EvolutionLayerComponent } from './evolution-layer';
import { HpBoxComponent, ItemState } from './hp-box';
import { ItemBannerComponent } from './item-banner';
import { SpeedSelectorComponent } from './speed-selector';
import { TrainerIntroComponent } from './trainer-intro';

/** Transform only changes what is seen */
function spriteOf(member: BattleMember, back = false): string {
  const { pokemonId, shiny } = member.transformedInto ?? member;
  return battleSprite(pokemonId, { back, shiny });
}

/**
 * The scene of a battle: the two Pokémon with their boxes and everything the director of the
 * screen it is in moves. What else a battle has over it is projected.
 */
@Component({
  selector: 'app-battle-scene',
  templateUrl: './battle-scene.html',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AbilityBannerComponent,
    BattleFieldComponent,
    EvolutionLayerComponent,
    HpBoxComponent,
    ItemBannerComponent,
    SpeedSelectorComponent,
    TrainerIntroComponent,
    TranslatePipe,
  ],
  host: { class: 'contents' },
})
export class BattleSceneComponent {
  protected readonly director = inject(BattleDirector);
  protected readonly ball = BALL_URL;

  readonly player = input.required<BattleMember>();
  readonly rival = input.required<BattleMember>();
  readonly phone = input(false);
  /** Off where nobody gains any: its place is kept */
  readonly experience = input(true);

  protected readonly playerImage = computed(() => spriteOf(this.player(), true));
  protected readonly rivalImage = computed(() => spriteOf(this.rival()));

  /** The Pokémon of the rival when it is a trainer, whose balls are shown */
  protected readonly rivalTeam = computed(() => {
    const battle = this.director.shown();
    return battle?.trainer ? battle.rival.members : null;
  });

  protected itemState(side: SideId): ItemState | null {
    const acting = this.director.actingItem();
    return acting?.side === side ? acting.state : null;
  }
}
