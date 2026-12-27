import { PokemonCopy } from './capture.model';

/** Whether the account has chosen its starter, and the ones there are, by their region: grass, fire and water */
export type StarterChoice = { chosen: boolean; options: number[] };

/** The copy of the starter, and where it is: in the team or, when it was full, in the Boxes */
export type ChosenStarter = { copy: PokemonCopy; place: 'TEAM' | 'BOX' };
