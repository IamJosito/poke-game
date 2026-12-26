import {
  catchChance,
  difficulty,
  fleeChance,
  ringSeconds,
  rollShiny,
  rollThrow,
  SHINY_CHANCE,
  THROW_FEEDBACK,
  MISS_VIBRATION,
  LEGENDARY_VIBRATION,
  streakAfter,
  streakIntensity,
  streakBonus,
  throwPitch,
  throwQuality,
  weaknessBonus,
} from './capture-rules';

describe('capture rules', () => {
  it('heats the music up at a streak of three and fully at five', () => {
    expect([0, 2, 3, 4, 5, 12].map(streakIntensity)).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it('rewards throwing when the ring is small', () => {
    expect([1, 0.76, 0.75, 0.52, 0.33, 0.32, 0.12].map((ring) => throwQuality(ring).name)).toEqual([
      'normal',
      'normal',
      'nice',
      'great',
      'great',
      'excellent',
      'excellent',
    ]);
  });

  it('sets the chances of every kind of throw', () => {
    const table = [3, 45, 190, 255].map((captureRate) => {
      const chance = (bonus?: number) => Number(catchChance(captureRate, bonus).toFixed(3));
      return {
        captureRate,
        normal: chance(),
        nice: chance(1.2),
        excellent: chance(2),
        flee: Number(fleeChance(captureRate).toFixed(3)),
        ringSeconds: Number(ringSeconds(captureRate).toFixed(2)),
        difficulty: difficulty(catchChance(captureRate)),
      };
    });

    expect(table).toMatchSnapshot();
    expect(difficulty(0.25)).toBe('medium');
  });

  it('shakes once per passed check, and catches after all of them', () => {
    const rolls =
      (...values: number[]) =>
      () =>
        values.shift()!;

    expect(rollThrow(0.0625, rolls(0.9))).toEqual({ caught: false, shakes: 0 });
    expect(rollThrow(0.0625, rolls(0.4, 0.4, 0.9))).toEqual({ caught: false, shakes: 2 });
    expect(rollThrow(0.0625, rolls(0.4, 0.4, 0.4, 0.9))).toEqual({ caught: false, shakes: 3 });
    expect(rollThrow(0.0625, rolls(0.4, 0.4, 0.4, 0.4))).toEqual({ caught: true, shakes: 3 });
    expect(rollThrow(1, () => 1)).toEqual({ caught: true, shakes: 3 });
  });

  it('keeps a streak of good throws that adds up to half the bonus', () => {
    const streaks = (
      ['nice', 'great', 'excellent', 'nice', 'nice', 'great', 'normal', 'nice'] as const
    ).reduce((list, quality) => [...list, streakAfter(list.at(-1) ?? 0, quality)], [] as number[]);

    expect(streaks).toEqual([1, 2, 3, 4, 5, 6, 0, 1]);
    expect([0, 1, 2, 5, 6, 20].map(streakBonus)).toEqual([1, 1.1, 1.2, 1.5, 1.5, 1.5]);
    // A better throw sounds higher, and so does each good throw in a row, up to the most bonus
    expect([1, 2, 5, 6, 9].map((streak) => throwPitch('nice', streak))).toEqual([0, 1, 4, 4, 4]);
    expect([throwPitch('great', 1), throwPitch('excellent', 3), throwPitch('normal', 0)]).toEqual([
      2, 5, 0,
    ]);
    expect(catchChance(45, 2 * streakBonus(5))).toBeGreaterThan(catchChance(45, 2));
  });

  it('shows off each throw by its quality', () => {
    expect(THROW_FEEDBACK).toMatchSnapshot();
    expect([MISS_VIBRATION, LEGENDARY_VIBRATION]).toMatchSnapshot();
  });

  it('finds a shiny pokemon once in a hundred, or as often as asked', () => {
    expect(SHINY_CHANCE).toBe(0.01);
    expect([0, 0.0099, 0.01, 0.5].map((roll) => rollShiny(SHINY_CHANCE, () => roll))).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(rollShiny(0, () => 0)).toBe(false);
    expect(rollShiny(1, () => 0.99)).toBe(true);
    expect(typeof rollShiny()).toBe('boolean');
  });

  it('gets easier the fewer HP are left in a battle, with the same numbers as the server', () => {
    const percents = (captureRate: number) =>
      [100, 50, 10, 1].map(
        (left) =>
          Math.round(catchChance(captureRate, weaknessBonus({ left, max: 100 })) * 1000) / 10,
      );

    // Those of `CatchingTest` of the backend: common, rare and legendary
    expect(percents(190)).toEqual([32.1, 68.7, 83.1, 85.3]);
    expect(percents(45)).toEqual([10.9, 29.2, 41.2, 43.6]);
    expect(percents(3)).toEqual([1.4, 4.2, 6.4, 6.9]);
  });
});
