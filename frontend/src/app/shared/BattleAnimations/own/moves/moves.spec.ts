import { OwnMove } from '../frame';
import { OWN_FILES, ownAnimation, ownAnimations } from './index';

describe('the own animations of the moves', () => {
  it('are in the file of their type, with the parts of their turns', async () => {
    for (const { load, moves } of Object.values(OWN_FILES)) {
      const whole = Object.keys((await load()).default).filter((id) => !id.includes(':'));
      expect(whole.sort()).toEqual([...moves].sort());
    }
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
    expect(await ownAnimation('thunderbolt')).toBeUndefined();
    expect(await ownAnimations('thunderbolt')).toEqual([]);
  });
});
