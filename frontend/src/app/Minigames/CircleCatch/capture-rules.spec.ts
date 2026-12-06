import { toPokemonDetail } from '../../transformer/pokemon-detail.transformer';
import {
  apiAbilities,
  apiEvolutionChain,
  apiPokemon,
  apiSpecies,
} from '../../testing/pokemon-detail';
import {
  captureContext,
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
  streakBonus,
  throwPitch,
  throwQuality,
} from './capture-rules';

describe('capture rules', () => {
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
      const chance = (power: number, bonus?: number) =>
        Number(catchChance(captureRate, power, bonus).toFixed(3));
      return {
        captureRate,
        pokeBall: chance(1),
        excellentPokeBall: chance(1, 2),
        ultraBall: chance(2),
        beastBall: chance(0.1),
        masterBall: chance(Infinity),
        flee: Number(fleeChance(captureRate).toFixed(3)),
        ringSeconds: Number(ringSeconds(captureRate).toFixed(2)),
        difficulty: difficulty(catchChance(captureRate, 1)),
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
    expect(catchChance(45, 1, 2 * streakBonus(5))).toBeGreaterThan(catchChance(45, 1, 2));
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

  it('describes the wild pokemon to the ball', () => {
    const detail = toPokemonDetail(apiPokemon(), apiSpecies(), apiEvolutionChain(), apiAbilities());
    const context = captureContext(detail, new Set([2, 99]), 3, new Date(2026, 0, 1, 22));

    expect(context).toMatchSnapshot();
    expect(captureContext(detail, new Set([25]), 1, new Date()).familyCaught).toBe(false);
    expect(captureContext({ ...detail, stats: [] }, new Set(), 1, new Date()).baseSpeed).toBe(0);
  });
});
