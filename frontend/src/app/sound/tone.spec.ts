import { arpeggio, duration, frequency, noise, note, slide, transpose } from './tone';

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

  it('moves a sequence by semitones, leaving the noise alone', () => {
    const tones = [note('A4', 0, 0.1), slide(200, 400, 0, 0.1), noise(0, 0.1)];

    expect(transpose(tones, 0)).toBe(tones);
    const [up, slid, hiss] = transpose(tones, 12);
    expect([up.frequency, slid.frequency, slid.to]).toEqual([880, 400, 800]);
    expect(hiss).toBe(tones[2]);
    expect(transpose(tones, -12)[0].frequency).toBe(220);
    expect(transpose(tones, 12)[0]).not.toHaveProperty('to');
  });
});
