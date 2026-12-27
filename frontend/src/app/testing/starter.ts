import { StarterChoice } from '../models/starter.model';

export const STARTER_OPTIONS = [
  1, 4, 7, 152, 155, 158, 252, 255, 258, 387, 390, 393, 495, 498, 501,
];

/** The answer of `GET /api/starter` */
export function starterChoice(chosen: boolean): StarterChoice {
  return { chosen, options: STARTER_OPTIONS };
}
