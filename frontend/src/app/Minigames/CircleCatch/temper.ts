/** First generation legendary and mythical Pokémon */
export const LEGENDARIES = [144, 145, 146, 150, 151];

/** How much a wild Pokémon moves around, from least to most */
export type Temper = 'calm' | 'restless' | 'wild' | 'legendary';

/** Rare species are wilder */
export function temperOf(pokemonId: number, captureRate: number): Temper {
  if (LEGENDARIES.includes(pokemonId)) {
    return 'legendary';
  }
  return captureRate >= 150 ? 'calm' : captureRate >= 60 ? 'restless' : 'wild';
}

/** Shares of the room available: `x` and `y` from -1 to 1, with `y` growing downwards */
type Position = { x: number; y: number };

/** Squared, so it slows down before turning back instead of bouncing sharply */
const hop = (angle: number) => -(Math.sin(angle) ** 2);

const MOVES: Record<Temper, (time: number) => Position> = {
  calm: (t) => ({ x: 0.2 * Math.sin(1.3 * t), y: 0 }),
  restless: (t) => ({ x: 0.55 * Math.sin(1.7 * t), y: 0.4 * hop(2.2 * t) }),
  wild: (t) => ({ x: 0.65 * Math.sin(2.3 * t) + 0.3 * Math.sin(5.3 * t), y: 0.9 * hop(3.1 * t) }),
  // Flies all over the room, up and down as well, with sudden swoops
  legendary: (t) => ({
    x: 0.6 * Math.sin(2.7 * t) + 0.4 * Math.sin(6.1 * t),
    y: Math.sin(4.3 * t),
  }),
};

/** Where the Pokémon is after some seconds; faster species get there sooner */
export function wildPosition(temper: Temper, baseSpeed: number, seconds: number): Position {
  const pace = 0.7 + Math.min(baseSpeed, 160) / 200;
  return MOVES[temper](seconds * pace);
}
