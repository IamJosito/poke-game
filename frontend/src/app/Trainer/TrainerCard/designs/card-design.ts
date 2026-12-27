import { computed, Directive, inject, input, output } from '@angular/core';
import { Reputation } from '../../../models/reputation.model';
import { MEDAL_COUNT } from '../../../services/medals';
import { LanguageService } from '../../../services/language.service';
import { formatAmount } from '../../../shared/Reputation/format-amount';

/** One of the Pokémon of the team, as every design draws it */
export type TeamMember = { id: number; name: string; spriteUrl: string };

/** What every design of the trainer card shows */
export type TrainerCardData = {
  /** Their username, or the word for a visitor */
  name: string;
  /** Six digits, with zeros on the left */
  trainerId: string;
  /** `null` leaves it out: nobody sees the money of a friend */
  money: number | null;
  /** How many species they have caught, out of `total` */
  caught: number;
  total: number;
  /** The day the adventure started, already written in the language; `null` when unknown */
  startedAt: string | null;
  sprite: { url: string; name: string; artist: string | null };
  /** The species caught most recently, the latest first, six at most */
  team: TeamMember[];
  /** The numbers of the gym medals won, from 1 */
  medals: readonly number[];
  /** When they first entered the Hall of Fame and, from the second one on, how many times; `null` until then */
  hall: string | null;
  /** The reputation of the account; `null` or missing for a visitor */
  reputation?: Reputation | null;
};

export const STAR_COUNT = 5;

/**
 * What all the designs of the trainer card share: the same inputs and outputs, so the card
 * swaps one for another. Stars and play time are not counted yet: they show empty.
 */
@Directive()
export abstract class CardDesign {
  readonly data = input.required<TrainerCardData>();
  /** The card of someone else: nothing in it can be pressed */
  readonly readOnly = input(false);
  /** The character was pressed: the picker opens */
  readonly changeCharacter = output<void>();
  /** A link inside the card goes somewhere else, so the card closes */
  readonly leave = output<void>();

  protected readonly language = inject(LanguageService).language;

  protected readonly starsEarned = 0;
  /** Whether each star is earned: none yet */
  protected readonly stars: readonly boolean[] = Array.from({ length: STAR_COUNT }, () => false);
  /** The reputation of the account; a visitor has none, so the block is left out */
  protected readonly reputation = computed(() => this.data().reputation ?? null);
  protected readonly medalsEarned = computed(() => this.data().medals.length);
  /** Share of the way to the league, from 0 to 100 */
  protected readonly medalPercent = computed(() =>
    Math.round((this.medalsEarned() / MEDAL_COUNT) * 100),
  );
  /** The place of each medal, won or not, with what a screen reader says of it */
  protected readonly medals = computed(() =>
    Array.from({ length: MEDAL_COUNT }, (_, index) => {
      const won = this.data().medals.includes(index + 1);
      return {
        number: index + 1,
        won,
        label: won ? ('trainer.wonMedal' as const) : ('trainer.lockedMedal' as const),
      };
    }),
  );
  protected readonly starCount = STAR_COUNT;
  protected readonly medalCount = MEDAL_COUNT;

  protected readonly money = computed(() => {
    const { money } = this.data();
    return money === null ? null : `₽${formatAmount(money, this.language())}`;
  });
  /** Share of the Pokédex caught, from 0 to 1 */
  protected readonly completion = computed(() => {
    const { caught, total } = this.data();
    return total ? Math.min(caught / total, 1) : 0;
  });
  protected readonly percent = computed(() => Math.round(this.completion() * 100));
}
