import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../../services/language.service';
import { FriendBattleStore, TEAMS_PATH } from '../../../store/friend-battle.store';
import { SelectMenuComponent } from '../../SelectMenu/select-menu';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { ChallengeTeams } from './challenge-teams';

const NONE = 'none';

/** The saved team to fight an even battle with, and the way to the page where they are edited */
@Component({
  selector: 'app-even-team-select',
  template: `
    <div class="pg-fld min-w-0 flex-1 max-md:basis-full">
      {{ 'friends.evenTeam' | translate }}
      <app-select-menu
        [class.off]="!options().length"
        [attr.inert]="options().length ? null : ''"
        [options]="options().length ? options() : none()"
        [label]="'friends.evenTeam' | translate"
        [value]="options().length ? '' + value() : '${NONE}'"
        (selected)="store.chooseTeam(+$event)"
        data-even-team
      />
    </div>
    <a
      class="pg-btn pg-lt max-md:w-full"
      style="min-height: 44px"
      [routerLink]="path"
      (click)="store.editTeams()"
      data-edit-teams
      >{{ 'friends.editTeams' | translate }}</a
    >
  `,
  styles: `
    .off {
      opacity: 0.6;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SelectMenuComponent, TranslatePipe],
  host: { class: 'flex items-end gap-2.5 max-md:flex-wrap' },
})
export class EvenTeamSelectComponent {
  protected readonly store = inject(FriendBattleStore);
  private readonly teams = inject(ChallengeTeams);
  private readonly language = inject(LanguageService);
  protected readonly path = TEAMS_PATH;

  /** The team chosen, or `null` when there are none */
  readonly value = input.required<number | null>();

  protected readonly options = computed(() =>
    (this.teams.even() ?? []).map(({ id, label }) => ({ id: `${id}`, label })),
  );
  protected readonly none = computed(() => [
    {
      id: NONE,
      label: this.teams.even() ? this.language.translate('friends.noSavedTeams') : '',
    },
  ]);
}
