import { Wallet } from './wallet.model';

/** The reputation of an account; the answer of `GET /api/reputation` */
export type Reputation = {
  level: number;
  /** Points in the current level */
  points: number;
  /** Points the next level asks for; 0 at the last level, 100 */
  next: number;
};

/** From a streak of `from` on, what the reputation earned is multiplied by, in tenths */
export type ReputationTier = { from: number; multiplier: number };

/**
 * What the server multiplied the reputation just earned by, in tenths, and the streak it comes from.
 * `tierUp` says that this win or capture is the one that reached its tier
 */
export type ReputationBoost = { multiplier: number; streak: number; tierUp: boolean };

/** What a capture adds to an answer of the server: the points won and the reputation after them */
export type ReputationReward = {
  reputationGained?: number;
  reputation?: Reputation;
};

/** The last level, whose reward is the five legendary Pokémon */
export const MAX_REPUTATION_LEVEL = 100;

export type RewardState = 'locked' | 'claimable' | 'claimed';

/** The rare item to choose at some levels, claimed apart from the reward of the level */
export type RareChoice = {
  state: RewardState;
  /** The items to choose from, while it can be claimed: three, or the ones left */
  options: string[];
  /** What it pays instead when the trainer has every rare item */
  money: number | null;
};

/** What reaching a level of reputation gives, and whether it has been claimed */
export type LevelReward = {
  level: number;
  /** Every tenth level gives something extra */
  milestone: boolean;
  state: RewardState;
  /** Balls, berries and materials of the Workshop */
  items: { id: string; quantity: number }[];
  money: number;
  shinyTokens: number;
  pokemon: { id: number; shiny: boolean; level: number }[];
  /** Only the levels with a rare item have it */
  choice?: RareChoice;
};

/** The answer of `GET /api/reputation/rewards` */
export type RewardList = {
  level: number;
  /** Levels reached with something not claimed yet */
  pending: number;
  /** Without a free slot the Pokémon of the last level cannot be claimed */
  boxesFull: boolean;
  rewards: LevelReward[];
};

/** The answer of claiming the reward of a level */
export type RewardClaim = {
  reward: LevelReward;
  pending: number;
  wallet: Wallet;
};

/** The answer of choosing the rare item of a level: the item given, or the money paid instead */
export type RareClaim = RewardClaim & { itemId: string | null; money: number | null };
