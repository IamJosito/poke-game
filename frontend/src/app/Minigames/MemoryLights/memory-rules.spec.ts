import { LIGHT_COUNT, MEMORY_LEVELS, randomPattern } from './memory-rules';

describe('memory rules', () => {
  it('makes longer and faster patterns for rarer Pokémon', () => {
    const { common, uncommon, rare, legendary } = MEMORY_LEVELS;
    const levels = [common, uncommon, rare, legendary];

    expect(levels.map(({ length }) => length)).toEqual([3, 5, 7, 10]);
    for (const [index, level] of levels.slice(1).entries()) {
      expect(level.litMs).toBeLessThan(levels[index].litMs);
      expect(level.gapMs).toBeLessThan(levels[index].gapMs);
    }
    expect(MEMORY_LEVELS).toMatchSnapshot();
  });

  it('draws patterns with any of the lights', () => {
    const rolls = [0, 0.2, 0.5, 0.7, 0.999];
    const pattern = randomPattern(rolls.length, () => rolls.shift()!);

    expect(pattern).toEqual([0, 1, 2, 3, LIGHT_COUNT - 1]);
  });
});
