import en from '../i18n/en.json';
import es from '../i18n/es.json';
import { ALL_GENERATIONS, generationsUpTo } from './generations';

describe('generations', () => {
  it('follow one another from the first species', () => {
    let next = 1;
    for (const { first, last } of ALL_GENERATIONS) {
      expect(first).toBe(next);
      next = last + 1;
    }
    expect(ALL_GENERATIONS.map(({ number }) => number)).toEqual(
      ALL_GENERATIONS.map((_, index) => index + 1),
    );
  });

  it('have the name of their region in both languages', () => {
    const regions = ALL_GENERATIONS.map(({ region }) => region);
    expect(Object.keys(es.regions)).toEqual(regions);
    expect(Object.keys(en.regions)).toEqual(regions);
  });

  it('are turned on once all their species are in the game', () => {
    const on = (count: number) => generationsUpTo(count).map(({ number }) => number);
    expect(on(151)).toEqual([1]);
    expect(on(250)).toEqual([1]);
    expect(on(251)).toEqual([1, 2]);
    expect(on(649)).toEqual([1, 2, 3, 4, 5]);
  });
});
