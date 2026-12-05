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
  rollThrow,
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

  it('describes the wild pokemon to the ball', () => {
    const detail = toPokemonDetail(apiPokemon(), apiSpecies(), apiEvolutionChain(), apiAbilities());
    const context = captureContext(detail, new Set([2, 99]), 3, new Date(2026, 0, 1, 22));

    expect(context).toMatchSnapshot();
    expect(captureContext(detail, new Set([25]), 1, new Date()).familyCaught).toBe(false);
    expect(captureContext({ ...detail, stats: [] }, new Set(), 1, new Date()).baseSpeed).toBe(0);
  });
});
