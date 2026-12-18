import { ReputationReward } from './reputation.model';
import { Reward } from './wallet.model';

/** What the server counts about the user in the arcade */
export type ArcadeScore = {
  captures: number;
  /** Captures in a row since the last Pokémon that got away */
  streak: number;
  bestStreak: number;
};

/**
 * An arcade event with what it paid and the score after it: the answer of a capture, which pays
 * at once, and of `POST /api/arcade/escapes` and `POST /api/arcade/finish`, which end the game
 */
export type ArcadeResult = Reward &
  ReputationReward & {
    score: ArcadeScore;
  };

/** A place of the ranking: only the public part of a trainer, with no id */
export type RankedTrainer = {
  rank: number;
  username: string;
  /** Null when the trainer never chose one */
  trainerSprite: string | null;
  cardStyle: string | null;
  captures: number;
  bestStreak: number;
};

/** Response of `GET /api/arcade/ranking` */
export type Ranking = {
  top: RankedTrainer[];
  /** The place of the user who asks, also outside of the top; null while they have no capture */
  me: RankedTrainer | null;
};
