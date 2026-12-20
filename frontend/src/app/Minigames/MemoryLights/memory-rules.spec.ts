import { LIGHT_COUNT, MEMORY_LEVELS, randomPattern, nearMiss, patternTiming } from './memory-rules';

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

  it('pauses and hurries inside a pattern, with one short light of every three', () => {
    const timing = patternTiming(MEMORY_LEVELS.common, 9);
    expect(timing.map(({ gapMs }) => gapMs)).toEqual([280, 280, 644, 154, 154, 476, 224, 280, 280]);
    expect(timing.map(({ litMs }) => litMs)).toEqual([600, 600, 420, 600, 600, 420, 600, 600, 420]);
    expect(patternTiming(MEMORY_LEVELS.rare)).toHaveLength(7);
  });

  it('calls a mistake close with one light left, or two on a long pattern', () => {
    expect(nearMiss(3, 2)).toBe(1);
    expect(nearMiss(3, 1)).toBeNull();
    expect(nearMiss(5, 3)).toBe(2);
    expect(nearMiss(5, 2)).toBeNull();
  });
});
