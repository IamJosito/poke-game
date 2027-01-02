import { PokemonCopy } from './capture.model';

/** The species a copy can evolve into with the Link Cable; empty when it cannot now */
export type LinkEvolutionOptions = { into: number[] };

/** The copy after evolving and the species it was */
export type LinkEvolved = { copy: PokemonCopy; evolvedFrom: number };
