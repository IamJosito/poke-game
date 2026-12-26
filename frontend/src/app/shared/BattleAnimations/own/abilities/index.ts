import type { OwnMove } from '../frame';
import absorb from './absorb';
import contact from './contact';
import endure from './endure';
import gen2 from './gen-2';
import gen3 from './gen-3';
import gen4 from './gen-4';
import gen5 from './gen-5';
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
  // Those of the Pokémon of the next generations, which nobody has until their rules are in the game
  ...gen2,
  ...gen3,
  ...gen4,
  ...gen5,
} satisfies Record<string, OwnMove>;

export type AbilityId = keyof typeof ABILITIES;
