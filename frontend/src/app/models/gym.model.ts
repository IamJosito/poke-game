import { PokemonCopy } from './capture.model';
import { PokemonType } from './pokemon-detail.model';

/** The two leagues, each one with its own medals; `hard` opens with the 8 medals of `normal` */
export type GymDifficulty = 'normal' | 'hard';

/** That of everyone in the hard league: the Pokémon of the player that are above it fight at it */
export const HARD_LEVEL = 50;

/** What beating a leader pays, apart from the experience */
export type GymReward = {
  money: number;
  reputation: number;
  /** An item to hold; `money` is what was paid for it instead as the player already had one */
  item: { id: string; money: number | null } | null;
};

/** A gym leader, with the id of `Trainer/catalog/rivals.json`. Who is in the team is not told */
export type GymLeader = {
  id: string;
  type: PokemonType;
  region: string;
  minLevel: number;
  maxLevel: number;
  /** The level each Pokémon chosen must reach: 1 in hard, where any will do */
  requiredLevel: number;
  teamSize: number;
  beaten: boolean;
  firstReward: GymReward;
  repeatReward: GymReward;
};

/** The leaders of a medal, from the weakest to the strongest; beating any of them wins it */
export type GymTier = { medal: number; open: boolean; won: boolean; leaders: GymLeader[] };

/**
 * One of the Elite Four or a Champion, found in `Trainer/catalog/rivals.json` by `region` and `id`. The
 * `type` is null when the team is of several
 */
export type LeagueRival = {
  id: string;
  type: PokemonType | null;
  region: string;
  champion: boolean;
};

/** What stops the next battle: a copy sent away or released, one that is busy, or an item held twice */
export type TeamProblem = 'COPY_GONE' | 'COPY_WORKING' | 'COPY_RESERVED' | 'ITEM_REPEATED';

/** The five battles the player is in the middle of */
export type LeagueRun = {
  /** In the order they are fought, the Champion last */
  rivals: LeagueRival[];
  /** The copies chosen that the player still has */
  team: PokemonCopy[];
  /** The battles won, so also the index in `rivals` of the next one */
  wins: number;
  /** Whether the next battle is halfway */
  battle: boolean;
  /** While it is not null the next battle cannot start, only be left */
  blocked: TeamProblem | null;
};

/** What the Champion pays, and the money of each one of the `battles` before */
export type LeagueReward = GymReward & { battles: number[] };

/** The Elite Four and the Champion, after the 8 medals */
export type League = {
  open: boolean;
  /** The level each Pokémon chosen must reach, one for the five battles; 1 in hard */
  requiredLevel: number;
  /** How many times the player has beaten the Champion */
  beaten: number;
  run: LeagueRun | null;
  firstReward: LeagueReward;
  repeatReward: LeagueReward;
};

/** Who a battle of the league is against, as `rival` is their team there, and which of the five it is */
export type LeagueBattle = Omit<LeagueRival, 'id'> & { rival: string; number: number };

/** The team as it was when it beat the Champion */
export type HallOfFameEntry = {
  /** ISO 8601 instant */
  enteredAt: string;
  rivals: LeagueRival[];
  team: { pokemonId: number; nickname?: string; level: number; shiny: boolean }[];
};

/** How a battle of the league ended */
export type LeagueEnd = {
  won: boolean;
  number: number;
  /** The first time that `number` is ever won */
  firstWin: boolean;
  /** What was paid, or null after losing */
  reward: GymReward | null;
  /** The Champion was beaten, so the league is over */
  champion: boolean;
  hallOfFame: HallOfFameEntry | null;
  /** After losing, those of the new draw */
  nextRivals: LeagueRival[] | null;
  difficulty: GymDifficulty;
};

/** What the trainer card tells of the Hall of Fame */
export type HallOfFame = {
  /** When the player first entered, as an ISO 8601 instant */
  firstAt: string;
  times: number;
};

/** The medals won, every leader and what comes after them */
export type GymLeague = { medals: number[]; tiers: GymTier[]; league: League };

/** The leader of this week with a team of their own, told only with its upgrade of the shiny shop */
export type WeeklyChallenge = {
  leader: string;
  type: PokemonType;
  region: string;
  minLevel: number;
  maxLevel: number;
  teamSize: number;
  /** Its token of this week is won: the next one comes on Monday */
  won: boolean;
  /** What winning pays, apart from the token */
  reward: GymReward;
};

/** `GET /api/gyms`, by difficulty. While `hard` is not `open`, neither is any of its medals */
export type Gyms = {
  normal: GymLeague;
  hard: GymLeague & { open: boolean };
  weekly?: WeeklyChallenge;
};

/** What beating a leader gave, with the turn that ends the battle */
export type GymWin = {
  firstWin: boolean;
  /** The one just won, or null when the player already had it */
  medal: number | null;
  /** The next one, whose leaders can be fought from now on */
  opened: number | null;
  reward: GymReward;
  /** Only on the win that completes them */
  allMedals: boolean;
  /** Whose medals they are */
  difficulty: GymDifficulty;
};
