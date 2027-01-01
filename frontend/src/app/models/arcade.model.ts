import { ReputationBoost, ReputationReward } from './reputation.model';
import { Reward, Wallet } from './wallet.model';

/** What the server counts about the user in the arcade */
export type ArcadeScore = {
  captures: number;
  /** Captures in a row since the last Pokémon that got away */
  streak: number;
  bestStreak: number;
};

/** Where the user stands in the game being played */
export type ArcadeStanding = {
  /** What the next capture will pay; 0 once the game has paid its most */
  nextReward: number;
  /** Best streak of the user in the minigame */
  personalBest: number;
  /** This game has beaten the record there was before it */
  newRecord: boolean;
};

/** Response of `POST /api/arcade/games`, which starts a game */
export type ArcadeStart = ArcadeStanding & { score: ArcadeScore };

/** An arcade capture with what it paid, which is paid at once, and the score after it */
export type ArcadeCapture = Reward &
  ReputationReward &
  ArcadeStanding & {
    score: ArcadeScore;
    /** What multiplied the reputation of this capture */
    reputationBoost?: ReputationBoost;
  };

/** How a game of the arcade went */
export type GameSummary = {
  /** Captures in a row in the game */
  captures: number;
  /** What the whole game paid, and the most it could */
  earned: number;
  cap: number;
  /** Place in the ranking of the minigame; null without one */
  position: number | null;
  /** Null when it is not known: a visitor has no record */
  personalBest: number | null;
  newRecord: boolean;
};

/** Response of `POST /api/arcade/escapes` and `POST /api/arcade/finish`, which end the game */
export type ArcadeEnd = GameSummary & {
  score: ArcadeScore;
  wallet: Wallet;
};

/** A place of the ranking: only the public part of a trainer, with no id */
export type RankedTrainer = {
  position: number;
  username: string;
  /** Null when the trainer never chose one */
  trainerSprite: string | null;
  cardStyle: string | null;
  bestStreak: number;
};

/** Response of `GET /api/arcade/ranking?game=`, the ranking of one minigame */
export type Ranking = {
  entries: RankedTrainer[];
  /** The place of the user who asks, also outside of the top; null while they have no record */
  me: RankedTrainer | null;
};
