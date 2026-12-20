import { Wallet } from './wallet.model';

/** The reputation of an account; the answer of `GET /api/reputation` */
export type Reputation = {
  level: number;
  /** Points in the current level */
  points: number;
  /** Points the next level asks for; 0 at the last level, 100 */
  next: number;
};

/** What a capture adds to an answer of the server: the points won and the reputation after them */
export type ReputationReward = {
  reputationGained?: number;
  reputation?: Reputation;
};

/** The last level, whose reward is the five legendary Pokémon */
export const MAX_REPUTATION_LEVEL = 100;

export type RewardState = 'locked' | 'claimable' | 'claimed';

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
};

/** The answer of `GET /api/reputation/rewards` */
export type RewardList = {
  level: number;
  /** Rewards reached and not claimed yet */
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
