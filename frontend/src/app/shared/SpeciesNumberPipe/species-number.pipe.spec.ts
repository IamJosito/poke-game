import { SpeciesNumberPipe } from './species-number.pipe';

describe('SpeciesNumberPipe', () => {
  it('fills up to three digits and sets no thousands apart', () => {
    expect([1, 25, 649, 1025].map((id) => new SpeciesNumberPipe().transform(id))).toEqual([
      '001',
      '025',
      '649',
      '1025',
    ]);
  });
});
