import { Music, musicTones, voiceBeats } from './music';

const MUSIC: Music[] = ['menu', 'pokedex', 'wild', 'farm', 'mine'];

describe('music', () => {
  it.each(MUSIC)('gives every voice of %s the same whole bars, so it loops in time', (music) => {
    const beats = voiceBeats(music);
    expect(new Set(beats).size).toBe(1);
    expect(beats[0] % 4).toBe(0);
  });

  it.each(MUSIC)('plays %s inside its loop, at sensible volumes', (music) => {
    const { tones, length } = musicTones(music);
    for (const tone of tones) {
      expect(tone.at + tone.length).toBeLessThanOrEqual(length);
      expect(tone.volume).toBeGreaterThan(0);
      expect(tone.volume).toBeLessThanOrEqual(1);
    }
  });

  it('keeps each tune as it was composed', () => {
    const summary = MUSIC.map((music) => {
      const { tones, length } = musicTones(music);
      return {
        music,
        length: Math.round(length * 1000) / 1000,
        notes: tones.length,
        start: tones.slice(0, 4),
      };
    });
    expect(summary).toMatchSnapshot();
  });
});
