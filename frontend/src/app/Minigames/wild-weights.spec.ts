import { SPECIES_COUNT } from '../catalog/species';
import { berryOf } from '../shared/Wallet/berries';
import { captureRateOf, fleeChanceWith } from './wild-weights';

describe('wild weights', () => {
  const berry = (id: string) => berryOf(id)!;

  it('knows the capture rate of every species of the game', () => {
    expect(captureRateOf(25)).toBe(190);
    expect(captureRateOf(150)).toBe(3);
    expect(captureRateOf(SPECIES_COUNT + 1)).toBeNull();
  });

  it('makes them run away less with Zreza', () => {
    expect(fleeChanceWith(0.3, [berry('cheri-berry')])).toBeCloseTo(0.15);
    expect(fleeChanceWith(0.3, [berry('rawst-berry')])).toBe(0.3);
    expect(fleeChanceWith(0.3, [])).toBe(0.3);
  });
});
