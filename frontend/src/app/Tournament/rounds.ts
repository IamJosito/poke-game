import type { LanguageService } from '../services/language.service';
import { formatAmount } from '../shared/Reputation/format-amount';
import type { TournamentEnd } from '../models/tournament.model';

/** The rounds of the tournament, from the round of 16 to the final */
export const ROUNDS = [1, 2, 3, 4] as const;
export type Round = (typeof ROUNDS)[number];

/** Where the tournament is, and its two pages */
export const TOURNAMENT_PATH = '/battles/tournament';
export const TOURNAMENT_TEAM_PATH = `${TOURNAMENT_PATH}/team`;
export const TOURNAMENT_BRACKET_PATH = `${TOURNAMENT_PATH}/bracket`;

/**
 * A text of a round: its `short` name, the `final` one of the titles («Octavos de final»), `at` when
 * the player is in it, `to` when they reach it and `out` when they lose there
 */
export function roundKey<T extends 'short' | 'final' | 'at' | 'to' | 'out'>(
  text: T,
  round: number,
) {
  return `tournamentRounds.${text}${round as Round}` as const;
}

/** What is told where no result is shown, as after giving up */
export function defeatText({ round, earned }: TournamentEnd, language: LanguageService): string {
  const out = language.translate(roundKey('out', round));
  const kept = earned
    ? language.translate('tournament.keeps', {
        money: formatAmount(earned, language.language()),
      })
    : language.translate('tournament.keepsNothing');
  return `${out}. ${kept}`;
}
