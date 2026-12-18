import { PokemonCopy } from '../models/capture.model';
import {
  MOVE_SLOTS,
  STAT_POINTS_MAX,
  TOTAL_POINTS_MAX,
  TRAINING_STATS,
  TrainingPrices,
  TrainingRequest,
} from '../models/training.model';

/** What is chosen in the training zone, in the shape the API takes it */
export type Draft = TrainingRequest;

/** The points, moves, nature and ability a copy has now */
export function draftOf(copy: PokemonCopy): Draft {
  return {
    points: TRAINING_STATS.map((key) => copy.statPoints[key]),
    moves: Array.from({ length: MOVE_SLOTS }, (_, slot) => copy.moves[slot]?.id ?? null),
    nature: copy.nature,
    ability: copy.ability,
  };
}

/** Points left to give, out of [TOTAL_POINTS_MAX] */
export function pointsLeft(draft: Draft): number {
  return TOTAL_POINTS_MAX - draft.points.reduce((sum, points) => sum + points, 0);
}

/** Sets the points of one stat, between 0 and what the stat and the points left allow */
export function setPoints(draft: Draft, stat: number, points: number): Draft {
  const room = pointsLeft(draft) + draft.points[stat];
  const clamped = Math.max(0, Math.min(STAT_POINTS_MAX, room, Math.round(points)));
  return { ...draft, points: draft.points.map((own, index) => (index === stat ? clamped : own)) };
}

/** The moves of [draft] that the copy did not have, whatever their place */
export function newMoves(original: Draft, draft: Draft): string[] {
  const had = new Set(original.moves);
  return draft.moves.filter((move): move is string => move !== null && !had.has(move));
}

/** Whether a place of the moves holds a move the copy did not have */
export function isNewMove(original: Draft, move: string | null): boolean {
  return move !== null && !original.moves.includes(move);
}

export type Cost = {
  points: number;
  moves: number;
  nature: number;
  ability: number;
  total: number;
};

/** What the changes cost: each point moved, each new move, and the nature and ability if changed */
export function costOf(original: Draft, draft: Draft, prices: TrainingPrices): Cost {
  const moved = draft.points.reduce(
    (sum, points, index) => sum + Math.abs(points - original.points[index]),
    0,
  );
  const points = moved * prices.point;
  const moves = newMoves(original, draft).length * prices.move;
  const nature = draft.nature === original.nature ? 0 : prices.nature;
  const ability = draft.ability === original.ability ? 0 : prices.ability;
  return { points, moves, nature, ability, total: points + moves + nature + ability };
}

/** Whether anything differs, so there is something to save or to lose */
export function isChanged(original: Draft, draft: Draft): boolean {
  return (
    draft.nature !== original.nature ||
    draft.ability !== original.ability ||
    draft.points.some((points, index) => points !== original.points[index]) ||
    draft.moves.some((move, index) => move !== original.moves[index])
  );
}

/** The API needs at least one move, no repeated one and no more points than it gives */
export function isValid(draft: Draft): boolean {
  const moves = draft.moves.filter((move) => move !== null);
  return moves.length > 0 && new Set(moves).size === moves.length && pointsLeft(draft) >= 0;
}
