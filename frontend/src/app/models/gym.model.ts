import { PokemonType } from './pokemon-detail.model';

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
  /** The level each Pokémon chosen must reach */
  requiredLevel: number;
  teamSize: number;
  beaten: boolean;
  firstReward: GymReward;
  repeatReward: GymReward;
};

/** The leaders of a medal, from the weakest to the strongest; beating any of them wins it */
export type GymTier = { medal: number; open: boolean; won: boolean; leaders: GymLeader[] };

/** `GET /api/gyms`: the medals won and every leader, by league */
export type Gyms = { normal: { medals: number[]; tiers: GymTier[] } };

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
};
