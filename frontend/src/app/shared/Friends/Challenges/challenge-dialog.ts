import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslationKey } from '../../../i18n/translations';
import { FriendBattleMode } from '../../../models/friend-battle.model';
import { Friend } from '../../../models/friend.model';
import { FriendBattleStore } from '../../../store/friend-battle.store';
import { PHONE_SCREEN } from '../../phone-screen';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { FriendDialogComponent } from '../Trades/friend-dialog';
import { MiniSpriteComponent } from '../Trades/mini-sprite';
import { ChallengeTeams } from './challenge-teams';
import { EvenTeamSelectComponent } from './even-team-select';

/** Challenges a friend to a battle, with the team of each one or with a saved one of level 50 */
@Component({
  selector: 'app-challenge-dialog',
  template: `
    <app-friend-dialog
      [heading]="'friends.challengeTitle' | translate: { name: friend().username }"
      [width]="700"
      (closed)="closed.emit()"
      data-testid="challenge-dialog"
    >
      <div>
        <p>{{ 'friends.challengeText' | translate: { name: friend().username } }}</p>
        <div class="grid shrink-0 grid-cols-1 gap-3.5 p-[3px] md:grid-cols-2">
          @for (option of options(); track option.mode) {
            <button
              type="button"
              class="pg-slot mode"
              [class.pg-sel]="mode() === option.mode"
              [class.off]="!option.enabled"
              [attr.aria-pressed]="mode() === option.mode"
              [disabled]="!option.enabled"
              (click)="store.chooseMode(option.mode)"
              [attr.data-mode]="option.mode"
            >
              <span class="flex w-full items-center justify-between text-[20px]">
                {{ option.name | translate }}
                <span class="radio" [class.on]="mode() === option.mode"></span>
              </span>
              <span class="pg-mut w-full text-left text-[15px] font-medium leading-[1.3]">{{
                option.text | translate
              }}</span>
              <span class="team" [class.even]="option.mode === 'even'">
                @for (pokemon of option.team; track $index) {
                  <app-mini-sprite
                    [pokemonId]="pokemon.pokemonId"
                    [shiny]="!!pokemon.shiny"
                    [size]="option.mode === 'even' && !phone ? 48 : 40"
                  />
                } @empty {
                  @if (option.missing; as missing) {
                    <span class="self-center" style="color: var(--ink2)">{{
                      missing | translate
                    }}</span>
                  }
                }
              </span>
            </button>
          }
        </div>
        <app-even-team-select class="pg-well shrink-0" [value]="team()?.id ?? null" />
        <p class="pg-mut">{{ 'friends.sameReward' | translate }}</p>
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
        [disabled]="mode() === null || sending()"
        (click)="send()"
        data-send-challenge
      >
        <app-pg-icon name="fight" [size]="18" />{{ 'friends.sendChallenge' | translate }}
      </button>
    </app-friend-dialog>
  `,
  styleUrl: './challenge-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EvenTeamSelectComponent,
    FriendDialogComponent,
    MiniSpriteComponent,
    PgIconComponent,
    TranslatePipe,
  ],
})
export class ChallengeDialogComponent {
  protected readonly store = inject(FriendBattleStore);
  private readonly teams = inject(ChallengeTeams);

  readonly friend = input.required<Friend>();
  readonly sent = output<void>();
  /** Without sending anything */
  readonly closed = output<void>();

  protected readonly phone = inject(PHONE_SCREEN)();
  protected readonly sending = signal(false);
  protected readonly error = signal<TranslationKey | null>(null);

  protected readonly team = computed(() => {
    const teams = this.teams.even() ?? [];
    return teams.find(({ id }) => id === this.store.draft()?.teamId) ?? teams.at(0) ?? null;
  });
  /** What was chosen while it is possible; otherwise the even one or, without teams, the normal one */
  protected readonly mode = computed((): FriendBattleMode | null => {
    const possible = {
      even: this.team() !== null,
      normal: this.teams.own().length > 0,
    };
    const chosen = this.store.draft()?.mode;
    if (chosen && possible[chosen]) {
      return chosen;
    }
    // Until the saved teams are known, nothing is chosen that would change right after
    return possible.even ? 'even' : possible.normal && this.teams.even() ? 'normal' : null;
  });
  protected readonly options = computed(() => [
    {
      mode: 'normal' as const,
      name: 'friends.normal' as const,
      text: 'friends.normalText' as const,
      team: this.teams.own(),
      enabled: this.teams.own().length > 0,
      missing: this.teams.ownLoading() ? null : ('friends.noTeam' as TranslationKey),
    },
    {
      mode: 'even' as const,
      name: 'friends.even' as const,
      text: 'friends.evenText' as const,
      team: this.team()?.pokemon ?? [],
      enabled: this.team() !== null,
      missing: this.teams.even() ? ('friends.noSavedTeams' as TranslationKey) : null,
    },
  ]);

  constructor() {
    this.teams.load();
  }

  protected async send(): Promise<void> {
    const mode = this.mode();
    if (!mode || this.sending()) {
      return;
    }
    this.sending.set(true);
    const team = mode === 'even' ? this.team()!.id : null;
    const error = await this.store.challenge(this.friend().id, mode, team);
    this.sending.set(false);
    this.error.set(error);
    if (!error) {
      this.sent.emit();
    }
  }
}
