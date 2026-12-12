import { countdown, roundMinutes, speciesRarity } from './farm-rules';

describe('farm rules', () => {
  it('tells the rarity of a species, common for an unknown one', () => {
    expect([1, 25, 150, 9999].map(speciesRarity)).toMatchSnapshot();
  });

  it('shows times', () => {
    expect([countdown(5), countdown(2700), countdown(6000)]).toEqual(['00:05', '45:00', '100:00']);
    expect(roundMinutes(8.649)).toBe(8.6);
  });
});
