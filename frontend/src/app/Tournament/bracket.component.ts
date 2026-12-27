import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../services/language.service';
import { MiniSpriteComponent } from '../shared/Friends/Trades/mini-sprite';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { CALM_MOTION } from '../shared/reduced-motion';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { PageClock } from '../shared/Standby/page-clock';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../sound/sound.service';
import { PLAYER_INDEX, TournamentStore } from '../store/tournament.store';
import { TrainerStore } from '../store/trainer.store';
import { entrantFace, playerFace } from '../Trainer/catalog/rivals';
import { BracketTreeComponent } from './bracket-tree';
import { BracketSlot, EntrantSlotComponent } from './entrant-slot';
import { roundKey, ROUNDS, TOURNAMENT_PATH } from './rounds';
import { tournamentPage } from './tournament-page';
import { TournamentStateComponent } from './tournament-state';

/** How long each entrant takes to come out, each battle to be settled, and the last one stays, in milliseconds */
const DRAW_MS = 140;
const BATTLE_MS = 520;
const LAST_MS = 900;

/**
 * The bracket of the tournament, at /battles/tournament/bracket. Right after the draw the entrants come
 * out one by one, and after a round won its battles are settled in order; it is all decided already, so
 * after a reload it is just as it stands. On phones it is seen round by round
 */
@Component({
  selector: 'app-bracket',
  templateUrl: './bracket.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BracketTreeComponent,
    EntrantSlotComponent,
    MiniSpriteComponent,
    PgIconComponent,
    RouterLink,
    ScreenComponent,
    TournamentStateComponent,
    TranslatePipe,
  ],
})
export class BracketComponent {
  protected readonly store = inject(TournamentStore);
  protected readonly phone = inject(PHONE_SCREEN);
  private readonly trainer = inject(TrainerStore);
  private readonly language = inject(LanguageService);
  private readonly sound = inject(SoundService);
  private readonly clock = inject(PageClock);
  private readonly calm = inject(CALM_MOTION);

  protected readonly rounds = ROUNDS;
  protected readonly roundKey = roundKey;

  /** What is being shown happening, if anything */
  protected readonly news = computed(() => (this.store.run() ? this.store.news() : null));
  /** How many entrants have come out, or battles of the round won have been settled */
  private readonly told = signal(0);
  private readonly steps = computed(() => {
    const news = this.news();
    const run = this.store.run();
    return !run || news === null
      ? 0
      : news === 'draw'
        ? run.entrants.length
        : run.bracket[news - 1].length;
  });
  /** The round being told, or else the one to play */
  protected readonly round = computed(() => {
    const news = this.news();
    return typeof news === 'number' ? news : (this.store.run()?.round ?? 1);
  });
  /** The one a phone shows */
  protected readonly viewed = linkedSignal<number>(() => this.round());

  private readonly faces = computed(() =>
    (this.store.run()?.entrants ?? []).map(({ index, name, category, woman }) =>
      category === null || index === PLAYER_INDEX
        ? playerFace(this.trainer.spriteId(), name)
        : entrantFace(category, woman, name),
    ),
  );

  /** Every round, with its two entrants by battle as far as they have been told */
  protected readonly bracket = computed((): BracketSlot[][][] => {
    const news = this.news();
    const told = this.told();
    const slot = (index: number | null, out: boolean, fresh: boolean): BracketSlot =>
      index === null
        ? null
        : { index, face: this.faces()[index], player: index === PLAYER_INDEX, out, fresh };
    return (this.store.run()?.bracket ?? []).map((battles, place) =>
      battles.map(({ one, two, winner }, battle) =>
        [one, two].map((index, side) => {
          const source = battle * 2 + side;
          if (news === 'draw') {
            return slot(place === 0 && source < told ? index : null, false, true);
          }
          // Who goes through is not known until their battle is settled
          const known = news === null || place !== news || source < told;
          const settled = news === null || place !== news - 1 || battle < told;
          return slot(
            known ? index : null,
            settled && winner !== null && winner !== index,
            place === news,
          );
        }),
      ),
    );
  });
  /** How many rounds of the player are over, as far as they have been told */
  protected readonly wins = computed(() => {
    const news = this.news();
    return typeof news === 'number' && !this.told() ? news - 1 : (this.store.run()?.round ?? 1) - 1;
  });
  protected readonly rival = computed(() => {
    const face = this.faces()[this.store.run()?.rival ?? -1];
    return face?.name[this.language.language()] ?? '';
  });
  /** Who the player has beaten, and who comes next */
  protected readonly path = computed(() => {
    const run = this.store.run();
    return (run?.bracket ?? []).slice(0, this.round()).map((battles, place) => {
      const { one, two } = battles[0];
      const rival = this.faces()[(one === PLAYER_INDEX ? two : one) ?? -1];
      return {
        round: place + 1,
        name: rival?.name[this.language.language()] ?? '',
        won: place < this.wins(),
      };
    });
  });

  constructor() {
    tournamentPage(({ run }) => (run ? null : TOURNAMENT_PATH));

    let stop: (() => void) | undefined;
    const next = () => {
      const left = this.steps() - this.told();
      const pace = this.news() === 'draw' ? DRAW_MS : BATTLE_MS;
      stop = this.clock.after(left ? pace : LAST_MS, () => {
        if (!left) {
          this.store.seen();
          return;
        }
        this.told.update((told) => told + 1);
        this.sound.play(left === 1 ? 'stamp' : 'pop');
        next();
      });
    };
    effect(() => {
      const news = this.news();
      untracked(() => {
        stop?.();
        this.told.set(0);
        if (news !== null && this.calm()) {
          this.store.seen();
        } else if (news !== null) {
          next();
        }
      });
    });
    inject(DestroyRef).onDestroy(() => {
      stop?.();
      // Left halfway, it is not told again
      if (this.news() !== null) {
        this.store.seen();
      }
    });
  }
}
