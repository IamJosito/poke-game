import { arpeggio, duration, frequency, noise, note, slide } from './tone';

describe('tone', () => {
  it('tunes notes to A4 = 440 Hz, with sharps and flats', () => {
    expect(['A4', 'A5', 'C4', 'C#5', 'Db5', 'Bb3', 'E2'].map(frequency)).toMatchSnapshot();
  });

  it('refuses a note it does not know', () => {
    expect(() => frequency('H4')).toThrow('Unknown note: H4');
  });

  it('writes notes, slides, noise and arpeggios as tones, and measures them', () => {
    const tones = [
      note('C5', 0, 0.1),
      slide(200, 400, 0.1, 0.2, 'sine', 0.5),
      noise(0.3, 0.05),
      ...arpeggio(['C5', 'E5'], 0.35, 0.1, 'triangle'),
    ];
    expect(tones).toMatchSnapshot();
    expect(duration(tones)).toBeCloseTo(0.55);
    expect(duration([])).toBe(0);
  });
});
