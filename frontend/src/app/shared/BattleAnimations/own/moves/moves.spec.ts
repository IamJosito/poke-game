import catalog from '../../../../catalog/pokedex-catalog.json';
import { MOVE_SOUNDS } from '../../../../sound/move-sounds';
import { OwnMove } from '../frame';
import { OWN_FILES, ownAnimation, ownAnimations } from './index';

describe('the own animations of the moves', () => {
  it('are in the file of their type, with the parts of their turns', async () => {
    for (const { load, moves } of Object.values(OWN_FILES)) {
      const whole = Object.keys((await load()).default).filter((id) => !id.includes(':'));
      expect(whole.sort()).toEqual([...moves].sort());
    }
  });

  it('are all those of their type in the game, and each one sounds', async () => {
    const wrong: string[] = [];
    for (const [file, { load, moves }] of Object.entries(OWN_FILES)) {
      // Those of status of Normal are apart
      const [type, status] = file.split('Status');
      const learnt = Object.entries(catalog.moves)
        .filter(([, move]) => move.type === type)
        .filter(([, move]) => type !== 'normal' || (move.cls === 'status') === (status === ''))
        .map(([id]) => id);
      expect(moves).toEqual(expect.arrayContaining(learnt));
      const animations = (await load()).default as Record<string, OwnMove>;
      for (const id of moves) {
        const { sounds, duration } = animations[id];
        if (!sounds.length) {
          wrong.push(`${id} is silent`);
        }
        for (const [at, sound] of sounds) {
          if (!MOVE_SOUNDS.includes(sound) || at >= duration) {
            wrong.push(`${id} does not sound ${sound} at ${at}`);
          }
        }
      }
    }
    expect(wrong).toEqual([]);
    // And Struggle
    expect(Object.values(OWN_FILES).flatMap(({ moves }) => moves).length).toBe(
      17 + 125 + 137 + 111 + 1,
    );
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
