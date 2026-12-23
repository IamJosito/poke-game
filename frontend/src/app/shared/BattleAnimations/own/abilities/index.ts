import type { OwnMove } from '../frame';
import absorb from './absorb';
import contact from './contact';
import endure from './endure';
import heal from './heal';
import power from './power';
import presence from './presence';
import protect from './protect';
import speed from './speed';
import stats from './stats';
import weather from './weather';

/**
 * The animation of each ability that does something, by its id in PokeAPI. The one with it is
 * always the attacker. Those of items and double battles have a design, but not a place here until
 * the game has them
 */
export const ABILITIES = {
  ...weather,
  ...contact,
  ...absorb,
  ...stats,
  ...power,
  ...speed,
  ...endure,
  ...protect,
  ...heal,
  ...presence,
} satisfies Record<string, OwnMove>;

export type AbilityId = keyof typeof ABILITIES;
