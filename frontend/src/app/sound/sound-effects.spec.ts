import { SOUND_EFFECTS } from './sound-effects';
import { duration } from './tone';

describe('SOUND_EFFECTS', () => {
  it('keeps every effect short and within volume', () => {
    for (const tones of Object.values(SOUND_EFFECTS)) {
      expect(tones.length).toBeGreaterThan(0);
      // The longest is the jingle of a legendary Pokémon
      expect(duration(tones)).toBeLessThan(2.5);
      expect(tones.every(({ volume }) => volume > 0 && volume <= 1)).toBe(true);
    }
  });

  it('keeps each effect as it was made', () => {
    expect(SOUND_EFFECTS).toMatchSnapshot();
  });
});
