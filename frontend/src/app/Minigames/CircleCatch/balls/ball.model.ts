import { LocalizedText, PokemonType } from '../../../models/pokemon-detail.model';

/** What a ball can look at to decide how good it is for one throw */
export type CaptureContext = {
  /** National Pokédex number of the wild Pokémon */
  pokemonId: number;
  types: PokemonType[];
  weightKilograms: number;
  baseSpeed: number;
  baseStatTotal: number;
  /** Chance of being female, from 0 to 1; `null` for genderless Pokémon */
  femaleRatio: number | null;
  /** Whether another member of its evolution family is already caught */
  familyCaught: boolean;
  /** Pokémon the trainer has caught */
  caughtCount: number;
  /** Throws at this encounter, counting the next one */
  throwNumber: number;
  /** Local time, from 0 to 23 */
  hour: number;
};

/** How the ball travels from the trainer to the Pokémon */
export type FlightStyle =
  'arc' | 'lob' | 'curve' | 'dart' | 'float' | 'zigzag' | 'corkscrew' | 'drop' | 'warp';

/** What happens on screen when the ball hits the Pokémon */
export type ImpactStyle = 'flash' | 'shockwave' | 'quake' | 'darkness' | 'ripple' | 'implosion';

/** How the particles spread when the Pokémon is caught */
export type BurstStyle = 'fountain' | 'ring' | 'rain' | 'sides' | 'spiral' | 'stars';

export type BallAnimation = {
  flight: FlightStyle;
  /** Seconds the ball is in the air */
  duration: number;
  /** Full turns during the flight; negative ones turn the other way */
  spins: number;
  /** Degrees the ball tilts on every shake */
  wobble: number;
  impact: ImpactStyle;
  /** Colours of the particles; the first one also tints the impact */
  colors: [string, ...string[]];
  /** A built-in shape, or a character drawn as a particle */
  particle: 'circle' | 'square' | 'star' | { text: string };
  burst: BurstStyle;
  /** Whether particles are left behind during the flight */
  trail: boolean;
};

export type BallDefinition = {
  /** Item id in PokeAPI */
  id: number;
  /** Item name in PokeAPI, which also names its sprite */
  name: string;
  label: LocalizedText;
  /** When the ball is better than usual, told to the player */
  hint: LocalizedText;
  /** Strength of a throw: 1 is a Poké Ball, `Infinity` never fails */
  power: (context: CaptureContext) => number;
  animation: BallAnimation;
};
