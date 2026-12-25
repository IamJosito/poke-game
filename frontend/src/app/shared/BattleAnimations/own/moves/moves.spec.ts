import disabledMoves from '../../../../../../../backend/src/main/resources/pokedex/disabled-moves.json';
import catalog from '../../../../catalog/pokedex-catalog.json';
import { MOVE_SOUNDS } from '../../../../sound/move-sounds';
import { OwnMove } from '../frame';
import { OWN_FILES, ownAnimation, ownAnimations } from './index';

const FILES = Object.entries(OWN_FILES);

/** The first file of its type, where a move is unless it is in the `*More` next to it */
const fileOf = (id: string, { type, cls }: { type: string; cls: string }) =>
  // Hidden Power is a move of Normal that always comes out as a Dark one here
  id === 'hidden-power'
    ? 'normal'
    : // Those of status of Normal are apart
      type === 'normal' && cls === 'status'
      ? 'normalStatus'
      : type;

/** Those that sound like a stat for something else than changing one */
const STAT_SOUNDS = ['focus-punch:fail', 'punishment', 'sunny-day'];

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

  it('are once each, those of the catalog in the file of their type or in its `*More`', () => {
    const catalogMoves: Record<string, { type: string; cls: string }> = catalog.moves;
    const all = FILES.flatMap(([, { moves }]) => moves as string[]);
    const wrong = FILES.flatMap(([file, { moves }]) =>
      moves
        .filter(
          (id) => id in catalogMoves && fileOf(id, catalogMoves[id]) !== file.replace('More', ''),
        )
        .map((id) => `${id} is in ${file}`),
    );

    expect(wrong).toEqual([]);
    expect(all.filter((id, index) => all.indexOf(id) !== index)).toEqual([]);
    // The catalog leaves out the disabled moves, and Struggle is in neither
    expect(new Set(all)).toEqual(
      new Set([...Object.keys(catalogMoves), ...disabledMoves, 'struggle']),
    );
  });

  it('sound, all of them', async () => {
    const wrong: string[] = [];
    for (const [, { load, moves }] of FILES) {
      const animations = (await load()).default as Record<string, OwnMove>;
      wrong.push(...moves.flatMap((id) => wrongSounds(id, animations[id])));
    }
    expect(wrong).toEqual([]);
  });

  it('leave the sound of a change of stats to its effect, not to hear it twice', async () => {
    const heard: string[] = [];
    for (const [, { load }] of FILES) {
      for (const [id, { sounds }] of Object.entries((await load()).default)) {
        if (sounds.some(([, sound]) => /^stat(Rise|Fall)/.test(sound))) heard.push(id);
      }
    }
    expect(heard.sort()).toEqual(STAT_SOUNDS);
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
