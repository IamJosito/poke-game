/** The reputation of an account; the answer of `GET /api/reputation` */
export type Reputation = {
  level: number;
  /** Points in the current level */
  points: number;
  /** Points the next level asks for; `null` at the last level */
  next: number | null;
  /** Whether the reputation is locked right now */
  locked: boolean;
  /** Points already saved */
  saved: number;
};

/** What a capture adds to an answer of the server: the points won and the reputation after them */
export type ReputationReward = {
  reputationGained?: number;
  reputation?: Reputation;
};

/** The points a capture gives for each rarity, as the server works them out */
export const REPUTATION_POINTS = {
  common: 10,
  uncommon: 25,
  rare: 50,
  legendary: 100,
} as const;
