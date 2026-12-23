import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { Challenge } from '../../../models/friend-battle.model';
import { FriendBattleStore } from '../../../store/friend-battle.store';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { FriendAvatarComponent } from '../friend-avatar';
import { FriendDialogComponent } from '../Trades/friend-dialog';
import { MiniSpriteComponent } from '../Trades/mini-sprite';
import { ChallengeTeams } from './challenge-teams';
import { EvenTeamSelectComponent } from './even-team-select';

/** Chooses the team to accept an even battle with. Closing it leaves the challenge among the requests */
@Component({
  selector: 'app-accept-challenge',
  template: `
    <app-friend-dialog
      [heading]="'friends.acceptChallenge' | translate"
      [width]="560"
      (closed)="closed.emit()"
      data-testid="accept-challenge"
    >
      <div>
        <div class="flex items-center gap-3">
          <app-friend-avatar [friend]="challenge().from" [size]="46" ring="var(--card)" />
          <p class="min-w-0 flex-1 break-words text-base leading-[1.3]">
            <b>{{ challenge().from.username }}</b> {{ 'friends.challengedEven' | translate }}
            {{ 'friends.chooseEvenTeam' | translate }}
          </p>
        </div>
        <div class="pg-well flex shrink-0 flex-col gap-3">
          <app-even-team-select [value]="team()?.id ?? null" />
          <div class="flex h-[72px] items-end justify-center gap-3" data-team>
            @for (pokemon of team()?.pokemon; track pokemon.pokemonId) {
              <app-mini-sprite
                [pokemonId]="pokemon.pokemonId"
                [shiny]="pokemon.shiny"
                [size]="62"
              />
            } @empty {
              @if (known()) {
                <p class="self-center text-center font-semibold" style="color: var(--ink2)">
                  {{ 'friends.createEvenTeam' | translate }}
                </p>
              }
            }
          </div>
        </div>
        @if (error(); as key) {
          <p
            class="pg-tag pg-rd self-start"
            style="white-space: normal; border-radius: 8px"
            role="alert"
          >
            {{ key | translate }}
          </p>
        }
      </div>
      <button
        dialogFooter
        type="button"
        class="pg-btn max-md:min-h-12 max-md:flex-1 max-md:!px-2.5"
        [disabled]="!team() || store.answering()"
        (click)="accept()"
        data-accept-challenge
      >
        <app-pg-icon name="fight" [size]="18" />{{ 'friends.acceptChallenge' | translate }}
      </button>
    </app-friend-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EvenTeamSelectComponent,
    FriendAvatarComponent,
    FriendDialogComponent,
    MiniSpriteComponent,
    PgIconComponent,
    TranslatePipe,
  ],
})
export class AcceptChallengeComponent {
  protected readonly store = inject(FriendBattleStore);
  private readonly teams = inject(ChallengeTeams);

  readonly challenge = input.required<Challenge>();
  readonly closed = output<void>();

  protected readonly known = computed(() => this.teams.even() !== null);
  protected readonly team = computed(() => {
    const teams = this.teams.even() ?? [];
    return teams.find(({ id }) => id === this.store.draft()?.teamId) ?? teams.at(0) ?? null;
  });
  protected readonly error = computed(() => {
    const error = this.store.error();
    return error?.id === this.challenge().id ? error.key : null;
  });

  constructor() {
    this.teams.load();
  }

  protected accept(): void {
    const team = this.team();
    if (team) {
      void this.store.accept(this.challenge().id, team.id);
    }
  }
}
