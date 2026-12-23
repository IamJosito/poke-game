import type { OwnMove } from '../frame';

/**
 * The moves with an animation of their own, by the file that has them, one for each type. To add a
 * type, write its file and list its moves here. The parts of a move of several turns are in the
 * file as `<move>:<part>` and are not listed.
 */
export const OWN_FILES = {
  fire: {
    load: () => import('./fire'),
    moves: [
      'ember',
      'flamethrower',
      'fire-blast',
      'fire-punch',
      'fire-fang',
      'blaze-kick',
      'flame-wheel',
      'flame-charge',
      'flare-blitz',
      'fire-spin',
      'heat-wave',
      'incinerate',
      'lava-plume',
      'inferno',
      'overheat',
      'sunny-day',
      'will-o-wisp',
    ],
  },
  water: {
    load: () => import('./water'),
    moves: [
      'aqua-jet',
      'aqua-ring',
      'aqua-tail',
      'brine',
      'bubble-beam',
      'crabhammer',
      'dive',
      'hydro-pump',
      'life-dew',
      'liquidation',
      'muddy-water',
      'rain-dance',
      'razor-shell',
      'soak',
      'surf',
      'water-gun',
      'water-pulse',
      'waterfall',
      'wave-crash',
      'whirlpool',
      'withdraw',
    ],
  },
  electric: {
    load: () => import('./electric'),
    moves: [
      'charge',
      'charge-beam',
      'discharge',
      'eerie-impulse',
      'electric-terrain',
      'electro-ball',
      'magnet-rise',
      'magnetic-flux',
      'nuzzle',
      'shock-wave',
      'spark',
      'thunder',
      'thunder-fang',
      'thunder-punch',
      'thunder-shock',
      'thunder-wave',
      'zap-cannon',
      'thunderbolt',
    ],
  },
  grass: {
    load: () => import('./grass'),
    moves: [
      'absorb',
      'aromatherapy',
      'bullet-seed',
      'giga-drain',
      'grassy-terrain',
      'ingrain',
      'leaf-blade',
      'leaf-storm',
      'leech-seed',
      'mega-drain',
      'petal-blizzard',
      'petal-dance',
      'power-whip',
      'razor-leaf',
      'seed-bomb',
      'sleep-powder',
      'solar-beam',
      'spore',
      'stun-spore',
      'synthesis',
      'vine-whip',
      'wood-hammer',
      'worry-seed',
    ],
  },
  ice: {
    load: () => import('./ice'),
    moves: [
      'aurora-beam',
      'blizzard',
      'freeze-dry',
      'haze',
      'ice-beam',
      'ice-fang',
      'ice-punch',
      'ice-shard',
      'icicle-crash',
      'icicle-spear',
      'icy-wind',
      'mist',
      'powder-snow',
      'sheer-cold',
      'snowscape',
    ],
  },
  fighting: {
    load: () => import('./fighting'),
    moves: [
      'aura-sphere',
      'axe-kick',
      'brick-break',
      'bulk-up',
      'close-combat',
      'counter',
      'cross-chop',
      'detect',
      'double-kick',
      'drain-punch',
      'dynamic-punch',
      'final-gambit',
      'focus-punch',
      'hammer-arm',
      'high-jump-kick',
      'low-kick',
      'low-sweep',
      'mach-punch',
      'quick-guard',
      'revenge',
      'reversal',
      'seismic-toss',
      'storm-throw',
      'submission',
      'superpower',
      'vacuum-wave',
      'vital-throw',
    ],
  },
  poison: {
    load: () => import('./poison'),
    moves: [
      'acid',
      'acid-armor',
      'acid-spray',
      'belch',
      'clear-smog',
      'coil',
      'cross-poison',
      'gastro-acid',
      'gunk-shot',
      'poison-fang',
      'poison-gas',
      'poison-jab',
      'poison-powder',
      'poison-sting',
      'sludge',
      'sludge-bomb',
      'sludge-wave',
      'smog',
      'toxic',
      'toxic-spikes',
      'venoshock',
    ],
  },
  // It has no type
  struggle: { load: () => import('./struggle'), moves: ['struggle'] },
} satisfies Record<string, OwnFile>;

interface OwnFile {
  load: () => Promise<{ default: Record<string, OwnMove> }>;
  moves: string[];
}

const FILE_OF = new Map(
  Object.values<OwnFile>(OWN_FILES).flatMap((file) => file.moves.map((move) => [move, file])),
);

/**
 * The animations of a move by its id in PokeAPI: its own and, as `<move>:<part>`, those of its
 * turns. Nothing when it has none yet or its file does not arrive: then Showdown's is used
 */
export async function ownAnimation(id: string): Promise<OwnMove | undefined> {
  const file = FILE_OF.get(id.split(':')[0]);
  try {
    return (await file?.load())?.default[id];
  } catch {
    return undefined;
  }
}

/** Those of a move and of each of its turns */
export async function ownAnimations(move: string): Promise<OwnMove[]> {
  const file = FILE_OF.get(move);
  const all = await file?.load().catch(() => undefined);
  return Object.entries(all?.default ?? {})
    .filter(([id]) => id.split(':')[0] === move)
    .map(([, animation]) => animation);
}
