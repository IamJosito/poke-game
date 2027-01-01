import { LocalizedText } from '../../../models/pokemon-detail.model';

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
  /** The Sparkle of the shiny token shop: its own trail, burst and ring, in its own colours */
  sparkle?: boolean;
};

export type BallDefinition = {
  /** Item id in PokeAPI */
  id: number;
  /** Item name in PokeAPI, which also names its sprite */
  name: string;
  label: LocalizedText;
  animation: BallAnimation;
};
