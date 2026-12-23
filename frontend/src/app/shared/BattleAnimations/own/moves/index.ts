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
