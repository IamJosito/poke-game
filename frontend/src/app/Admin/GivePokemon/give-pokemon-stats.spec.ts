import { PokemonStat } from '../../models/pokemon-detail.model';
import { statsAt } from './give-pokemon-stats';

const BASE: PokemonStat[] = [
  { name: 'hp', value: 45 },
  { name: 'attack', value: 49 },
  { name: 'defense', value: 49 },
  { name: 'special-attack', value: 65 },
  { name: 'special-defense', value: 65 },
  { name: 'speed', value: 45 },
];

describe('statsAt', () => {
  it('works the stats out with IVs of 31, the points and the nature', () => {
    expect(statsAt(BASE, 50, [0, 0, 0, 0, 0, 0])).toMatchSnapshot();
    const stats = statsAt(BASE, 50, [2, 32, 0, 0, 0, 0], 'attack', 'speed');
    expect(stats.hp).toBe(122);
    expect(stats.attack).toBe(Math.floor((Math.floor((2 * 49 + 31) / 2) + 5 + 32) * 1.1));
    expect(stats.speed).toBe(Math.floor((Math.floor((2 * 45 + 31) / 2) + 5) * 0.9));
  });

  it('leaves Shedinja with a single HP, at any level and with any points', () => {
    const shedinja = BASE.map((stat) => (stat.name === 'hp' ? { ...stat, value: 1 } : stat));
    for (const level of [1, 50, 100]) {
      expect(statsAt(shedinja, level, [32, 0, 0, 0, 0, 0]).hp).toBe(1);
    }
  });

  it('gives 0 for the stats without a base', () => {
    expect(statsAt([], 10, [0, 0, 0, 0, 0, 0]).hp).toBe(0);
  });
});
