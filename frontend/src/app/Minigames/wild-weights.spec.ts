import { BERRIES, berryOf } from '../shared/Wallet/berries';
import {
  captureRateOf,
  fleeChanceWith,
  pickWeighted,
  shinyChanceWith,
  typesOf,
  wildWeight,
} from './wild-weights';

describe('wild weights', () => {
  const berry = (id: string) => berryOf(id)!;

  it('knows the types and capture rate of every first generation species', () => {
    expect(typesOf(6)).toEqual(['fire', 'flying']);
    expect(typesOf(35)).toEqual(['fairy']);
    expect(typesOf(152)).toEqual([]);
    expect(captureRateOf(25)).toBe(190);
    expect(captureRateOf(150)).toBe(3);
    expect(captureRateOf(152)).toBeNull();
    for (let id = 1; id <= 151; id++) {
      expect(typesOf(id).length).toBeGreaterThan(0);
    }
  });

  it('weighs every species the same without a berry, or with one that does not change the wild', () => {
    for (const id of [1, 16, 150]) {
      expect(wildWeight(id, null)).toBe(1);
      expect(wildWeight(id, berry('pecha-berry'))).toBe(1);
      expect(wildWeight(id, berry('cheri-berry'))).toBe(1);
    }
  });

  it('favours rarer species with Atania and the species of its type with a type berry', () => {
    // Pidgey is common, Pikachu uncommon, Bulbasaur rare and Mewtwo legendary
    const atania = [16, 25, 1, 150].map((id) => wildWeight(id, berry('chesto-berry')));
    const caoca = [4, 6, 25].map((id) => wildWeight(id, berry('occa-berry')));

    expect({ atania, caoca, beyond: wildWeight(152, berry('chesto-berry')) }).toMatchSnapshot();
    expect(atania[0]).toBeLessThan(atania[2]);
    expect(caoca[1]).toBeGreaterThan(caoca[2]);
  });

  it('has the Pokémon of every type a berry calls, but the dark type, which is not in the first generation', () => {
    const counts = Object.fromEntries(
      BERRIES.filter(({ type }) => type).map(({ id, type }) => [
        type,
        Array.from({ length: 151 }, (_, i) => i + 1).filter(
          (pokemonId) => wildWeight(pokemonId, berry(id)) > 1,
        ).length,
      ]),
    );

    expect(counts).toMatchSnapshot();
    expect(counts['dark']).toBe(0);
  });

  it('picks by weight', () => {
    const weights: Record<string, number> = { a: 1, b: 2, c: 1 };
    const pick = (random: number) =>
      pickWeighted(
        ['a', 'b', 'c'],
        (item) => weights[item],
        () => random,
      );

    expect([0, 0.3, 0.74, 0.76].map(pick)).toEqual(['a', 'b', 'b', 'c']);
    // A random number of 1 would go past the end, which falls back on the last one
    expect(pick(1)).toBe('c');
    expect(pickWeighted([], () => 1)).toBeUndefined();
  });

  it('makes them run away less with Zreza and shinier with Safre', () => {
    expect(fleeChanceWith(0.3, berry('cheri-berry'))).toBeCloseTo(0.15);
    expect(fleeChanceWith(0.3, berry('rawst-berry'))).toBe(0.3);
    expect(fleeChanceWith(0.3, null)).toBe(0.3);
    expect(shinyChanceWith(0.01, berry('rawst-berry'))).toBe(0.02);
    expect(shinyChanceWith(0.01, berry('cheri-berry'))).toBe(0.01);
    // An event with better odds keeps them
    expect(shinyChanceWith(1, berry('rawst-berry'))).toBe(1);
  });
});
