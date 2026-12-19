import { SOUND_EFFECTS } from './sound-effects';
import { duration } from './tone';

describe('SOUND_EFFECTS', () => {
  it('keeps every effect short and within volume', () => {
    // The tune of an evolution and the climb under it last as long as the evolution does
    const { evomusic, evo, ...effects } = SOUND_EFFECTS;
    expect(duration(evomusic)).toBeCloseTo(4.2);
    expect(duration(evo)).toBeCloseTo(3.36);
    for (const tones of Object.values(effects)) {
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
