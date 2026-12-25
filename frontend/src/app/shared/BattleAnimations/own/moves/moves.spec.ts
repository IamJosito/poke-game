import disabledMoves from '../../../../../../../backend/src/main/resources/pokedex/disabled-moves.json';
import catalog from '../../../../catalog/pokedex-catalog.json';
import { MOVE_SOUNDS } from '../../../../sound/move-sounds';
import { OwnMove } from '../frame';
import { OWN_FILES, ownAnimation, ownAnimations } from './index';

/** The files of the moves no Pokémon can use yet, which are not in the catalog */
const isMore = (file: string) => file.endsWith('More');
const FILES = Object.entries(OWN_FILES);
const IN_USE = FILES.filter(([file]) => !isMore(file));

/** What is wrong with how a move sounds */
const wrongSounds = (id: string, { sounds, duration }: OwnMove): string[] => [
  ...(sounds.length ? [] : [`${id} is silent`]),
  ...sounds
    .filter(([at, sound]) => !MOVE_SOUNDS.includes(sound) || at >= duration)
    .map(([at, sound]) => `${id} does not sound ${sound} at ${at}`),
];

describe('the own animations of the moves', () => {
  it('are in the file of their type, with the parts of their turns', async () => {
    for (const { load, moves } of Object.values(OWN_FILES)) {
      const whole = Object.keys((await load()).default).filter((id) => !id.includes(':'));
      expect(whole.sort()).toEqual([...moves].sort());
    }
  });

  it('are all those of their type in the game, and each one sounds', async () => {
    const wrong: string[] = [];
    for (const [file, { load, moves }] of IN_USE) {
      // Those of status of Normal are apart
      const [type, status] = file.split('Status');
      const learnt = Object.entries(catalog.moves)
        .filter(([, move]) => move.type === type)
        .filter(([, move]) => type !== 'normal' || (move.cls === 'status') === (status === ''))
        .map(([id]) => id);
      expect(moves).toEqual(expect.arrayContaining(learnt));
      const animations = (await load()).default as Record<string, OwnMove>;
      wrong.push(...moves.flatMap((id) => wrongSounds(id, animations[id])));
    }
    expect(wrong).toEqual([]);
    // And Struggle
    expect(IN_USE.flatMap(([, { moves }]) => moves).length).toBe(17 + 125 + 137 + 111 + 1);
  });

  it('of the `*More` files are those of moves still disabled, once each, and sound', async () => {
    const wrong: string[] = [];
    const seen = new Set<string>();
    for (const [file, { load, moves }] of FILES.filter(([name]) => isMore(name))) {
      // Next to those of its type
      expect(Object.keys(OWN_FILES)).toContain(file.replace('More', ''));
      const animations = (await load()).default as Record<string, OwnMove>;
      for (const id of moves) {
        if (!disabledMoves.includes(id) || id in catalog.moves) {
          wrong.push(`${id} is not disabled`);
        }
        if (seen.has(id)) {
          wrong.push(`${id} is repeated`);
        }
        seen.add(id);
        wrong.push(...wrongSounds(id, animations[id]));
      }
    }
    expect(wrong).toEqual([]);
  });

  it('are those of the 390 moves of the game, whether they can be used yet or not', async () => {
    const without: string[] = [];
    for (const id of Object.keys(catalog.moves)) {
      if (!(await ownAnimation(id))?.sounds.length) {
        without.push(id);
      }
    }
    expect(Object.keys(catalog.moves)).toHaveLength(390);
    expect(without).toEqual([]);
  });

  it.each(Object.keys(OWN_FILES))('of the %s type last and sound as designed', async (type) => {
    const { default: moves } = (await OWN_FILES[type as keyof typeof OWN_FILES].load()) as {
      default: Record<string, OwnMove>;
    };
    expect(
      Object.entries(moves).map(
        ([id, { duration, sounds }]) =>
          `${id} ${duration}: ${sounds.map(([at, sound]) => `${sound} ${at}`).join(', ')}`,
      ),
    ).toMatchSnapshot();
  });

  it('are found by the id of the move, and none for those without one', async () => {
    expect((await ownAnimation('ember'))?.duration).toBe(1.45);
    expect((await ownAnimations('fire-spin')).length).toBe(3);
    expect(await ownAnimation('ember:n')).toBeUndefined();
    expect(await ownAnimation('not-a-move')).toBeUndefined();
    expect(await ownAnimations('not-a-move')).toEqual([]);
  });
});
