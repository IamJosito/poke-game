import type { BattleMember, TrainerCategory } from './battle.model';

/**
 * The rare item of the final. `id` is null until it is won, as nobody knows which one it will be, and when the player
 * has them all: `money` is then what is paid instead
 */
export type TournamentItem = { id: string | null; money: number | null };

/** One of the 16, by their place in the bracket; the player is always the first one */
export type TournamentEntrant = {
  index: number;
  name: string;
  /** The class of trainer, found in `Trainer/catalog/rivals.json`; null for the player */
  category: TrainerCategory | null;
  /** Which name and sprite of the class it has: only `EXPERT` has those of a woman too */
  woman: boolean;
  player: boolean;
  out: boolean;
};

/** Who fight and who won, by their index; null while it is not known */
export type BracketBattle = { one: number | null; two: number | null; winner: number | null };

/** The four rounds, of 8, 4, 2 and 1 battles */
export type TournamentBracket = BracketBattle[][];

/** The tournament the player is in the middle of */
export type TournamentRun = {
  /** The one to play, from 1 to 4 */
  round: number;
  entrants: TournamentEntrant[];
  bracket: TournamentBracket;
  /** The index of who the player fights now */
  rival: number;
  /** The Pokémon lent, as they start each battle */
  team: BattleMember[];
  /** The money of the rounds won */
  earned: number;
  /** Whether the battle of this round is halfway */
  battle: boolean;
};

/** `GET /api/tournament` */
export type Tournament = {
  open: boolean;
  /** How many of the 8 that open it the player has */
  medals: number;
  rewards: {
    /** The money of the round of 16, the quarterfinals and the semifinal */
    rounds: number[];
    /** What winning it would give now */
    win: { money: number; reputation: number; item: TournamentItem };
  };
  run: TournamentRun | null;
};

/** Which battle of the tournament it is */
export type TournamentBattle = {
  round: number;
  rival: { index: number; name: string; category: TrainerCategory; woman: boolean };
};

/** How a battle of the tournament ended; leaving the tournament answers the same */
export type TournamentEnd = {
  won: boolean;
  round: number;
  /** All of it is won */
  champion: boolean;
  /** What this round paid */
  money: number;
  /** What all of them have paid, without that of the item */
  earned: number;
  /** Only for the champion */
  item: TournamentItem | null;
  bracket: TournamentBracket;
};
