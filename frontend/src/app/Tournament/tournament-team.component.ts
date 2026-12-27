import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MiniSpriteComponent } from '../shared/Friends/Trades/mini-sprite';
import { SpeciesNames } from '../shared/Friends/Trades/trade-names';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../shared/TypeLabel/type-label';
import { TournamentStore } from '../store/tournament.store';
import { TOURNAMENT_BRACKET_PATH, TOURNAMENT_PATH } from './rounds';
import { tournamentPage } from './tournament-page';
import { TournamentStateComponent } from './tournament-state';

/** The six Pokémon lent for the whole tournament, at /battles/tournament/team */
@Component({
  selector: 'app-tournament-team',
  template: `
    <app-screen
      [heading]="(phone() ? 'tournament.teamPhone' : 'tournament.team') | translate"
      [titled]="true"
    >
      <p screenSubtitle class="pg-mut m-0 max-md:text-[13px]">
        {{ (phone() ? 'tournament.teamPhoneText' : 'tournament.teamText') | translate }}
      </p>
      @if (team() && !phone()) {
        <a screenTitle class="pg-btn pg-lg" [routerLink]="bracketPath" data-bracket>
          {{ 'tournament.seeBracket' | translate }}<app-pg-icon name="arrow" [size]="18" />
        </a>
      }

      <div
        class="flex h-full flex-col gap-3 p-3 font-medium leading-[1.3] md:min-h-[480px] md:px-6 md:pb-5 md:pt-3.5"
      >
        @if (team(); as team) {
          @if (phone()) {
            <ng-container [ngTemplateOutlet]="members" />
            <a class="pg-btn pg-lg pg-full" [routerLink]="bracketPath" data-bracket>
              {{ 'tournament.seeBracket' | translate }}<app-pg-icon name="arrow" [size]="18" />
            </a>
          } @else {
            <div class="pg-scene picture pg-torneo relative min-h-0 flex-1 p-6">
              <div class="shade"></div>
              <ng-container [ngTemplateOutlet]="members" />
            </div>
          }
          <ng-template #members>
            <ul
              class="relative m-0 grid list-none grid-cols-2 gap-2.5 p-0 md:h-full md:grid-cols-3 md:grid-rows-2 md:gap-[18px]"
              data-team
            >
              @for (member of team; track $index) {
                <li class="pg-slot h-[132px] !gap-1 md:h-auto md:!gap-2.5">
                  <app-mini-sprite
                    [pokemonId]="member.pokemonId"
                    [shiny]="member.shiny"
                    [size]="phone() ? 70 : 150"
                  />
                  <b class="text-[16px] md:text-[22px]">{{ names.of(member.pokemonId) }}</b>
                  <span class="flex items-center gap-1 md:gap-1.5">
                    @for (type of member.types; track type) {
                      <app-type-label [type]="type" />
                    }
                    @if (!phone()) {
                      <span class="text-[13px] tabular-nums text-[var(--ink2)]">{{
                        'battle.level' | translate: { level: member.level }
                      }}</span>
                    }
                  </span>
                </li>
              }
            </ul>
          </ng-template>
        } @else {
          <app-tournament-state />
        }
      </div>
    </app-screen>
  `,
  styleUrl: './tournament.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MiniSpriteComponent,
    NgTemplateOutlet,
    PgIconComponent,
    RouterLink,
    ScreenComponent,
    TournamentStateComponent,
    TranslatePipe,
    TypeLabelComponent,
  ],
})
export class TournamentTeamComponent {
  private readonly store = inject(TournamentStore);
  protected readonly phone = inject(PHONE_SCREEN);
  protected readonly names = inject(SpeciesNames);

  protected readonly bracketPath = TOURNAMENT_BRACKET_PATH;
  protected readonly team = computed(() => this.store.run()?.team ?? null);

  constructor() {
    tournamentPage(({ run }) => (run ? null : TOURNAMENT_PATH));
  }
}
