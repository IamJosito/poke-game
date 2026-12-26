import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { BattleTeam } from '../models/battle.model';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { battleSprite, genderSign, hpClass, leavingNote } from './battle-view';

/** The team always has six places, taken or not */
const PLACES = 6;

/** "Your team", to change the Pokémon fighting or to choose who comes after a fainted one. A sheet on phones */
@Component({
  selector: 'app-team-dialog',
  templateUrl: './team-dialog.html',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PgIconComponent],
})
export class TeamDialogComponent {
  readonly team = input.required<BattleTeam>();
  readonly names = input.required<string[]>();
  readonly disabled = input(false);
  /** Off when someone has to be chosen */
  readonly closable = input(true);
  /** Name of the one leaving with Teleport or because of what it held */
  readonly teleporting = input<string | null>(null);
  readonly phone = input(false);
  readonly picked = output<number>();
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected readonly slots = computed(() => {
    const { members, active, reviving } = this.team();
    return members.map((member, index) => {
      const ratio = member.hp / member.maxHp;
      const fainted = member.hp <= 0;
      const state: 'current' | 'fainted' | 'ready' | 'revive' = fainted
        ? reviving
          ? 'revive'
          : 'fainted'
        : index === active
          ? 'current'
          : 'ready';
      return {
        member,
        index,
        state,
        // A Revival Blessing is only for the ones that have fainted
        pickable: reviving ? state === 'revive' : state === 'ready',
        labelKey: `battleSlot.${state}` as const,
        noteKey: `battleNote.${reviving && state === 'ready' ? 'standing' : state}` as const,
        name: this.names()[index],
        gender: genderSign(member),
        icon: battleSprite(member.pokemonId, { shiny: member.shiny }),
        percent: Math.round(ratio * 100),
        barClass: hpClass(ratio),
      };
    });
  });

  /** What is told under the team, by why somebody has to be chosen */
  protected readonly noteKey = computed(() => {
    if (!this.teleporting()) {
      return this.closable() ? 'battle.switchNote' : 'battle.forcedNote';
    }
    return this.team().reviving ? 'battle.reviveNote' : leavingNote(this.team());
  });

  protected readonly heading = computed(() =>
    this.team().reviving
      ? 'battle.reviveHeading'
      : this.closable()
        ? 'battle.team'
        : 'battle.chooseHeading',
  );

  /** The places with nobody in them */
  protected readonly empties = computed(() =>
    Array.from({ length: Math.max(0, PLACES - this.team().members.length) }, (_, index) => index),
  );

  /** The one on the field, which is the one that has to be replaced */
  protected readonly faintedName = computed(() => this.names()[this.team().active] ?? '');

  /** Escape closes it, unless someone has to be chosen */
  protected cancel(event: Event): void {
    event.preventDefault();
    if (this.closable()) {
      this.closed.emit();
    }
  }
}
