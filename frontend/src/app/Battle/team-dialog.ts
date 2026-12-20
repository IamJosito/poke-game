import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  ViewEncapsulation,
} from '@angular/core';
import { BattleTeam } from '../models/battle.model';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { battleSprite, genderSign, hpColor } from './battle-view';

/** "Your team", to change the Pokémon fighting or to choose who comes after a fainted one */
@Component({
  selector: 'app-team-dialog',
  templateUrl: './team-dialog.html',
  styleUrl: './team-dialog.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
})
export class TeamDialogComponent {
  readonly team = input.required<BattleTeam>();
  readonly names = input.required<string[]>();
  readonly disabled = input(false);
  /** Off when someone has to be chosen */
  readonly closable = input(true);
  /** Name of the one leaving with Teleport */
  readonly teleporting = input<string | null>(null);
  readonly picked = output<number>();
  readonly closed = output<void>();

  protected readonly slots = computed(() => {
    const { members, active } = this.team();
    return members.map((member, index) => {
      const ratio = member.hp / member.maxHp;
      const fainted = member.hp <= 0;
      const state: 'current' | 'fainted' | 'ready' = fainted
        ? 'fainted'
        : index === active
          ? 'current'
          : 'ready';
      return {
        member,
        index,
        state,
        labelKey: `battleSlot.${state}` as const,
        noteKey: `battleNote.${state}` as const,
        name: this.names()[index],
        gender: genderSign(member),
        icon: battleSprite(member.pokemonId, { shiny: member.shiny }),
        percent: Math.round(ratio * 100),
        color: hpColor(ratio),
      };
    });
  });
}
