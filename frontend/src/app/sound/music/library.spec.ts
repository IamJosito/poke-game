import { TRACKS } from './library';
import { Music, Track } from './track';

const MUSIC = Object.keys(TRACKS) as Music[];

describe('music', () => {
  it.each(MUSIC)('gives every voice of %s the same whole bars, so it loops in time', (music) => {
    const beats = TRACKS[music].beats();
    expect(new Set(beats).size).toBe(1);
    expect(beats[0] % 4).toBe(0);
  });

  it.each(MUSIC)('plays %s inside its loop, at sensible volumes', (music) => {
    const track = TRACKS[music];
    for (const tone of track.layers().flatMap(({ tones }) => tones)) {
      expect(tone.at + tone.length).toBeLessThanOrEqual(track.length);
      expect(tone.volume).toBeGreaterThan(0);
      expect(tone.volume).toBeLessThanOrEqual(1);
    }
  });

  it.each(MUSIC)('keeps %s as it was composed', (music) => {
    const track = TRACKS[music];
    expect({
      length: Math.round(track.length * 1000) / 1000,
      layers: track.layers().map(({ from, tones }) => ({
        from,
        notes: tones.length,
        pitches: Math.round(tones.reduce((sum, { frequency }) => sum + frequency, 0)),
        start: tones.slice(0, 4),
      })),
    }).toMatchSnapshot();
  });

  it('has more voices waiting only in the tunes a streak heats up', () => {
    const layered = MUSIC.filter((music) => TRACKS[music].layers().length > 1);
    expect(layered).toEqual(['throw', 'lights', 'whack']);
    expect(TRACKS.throw.layers().map(({ from }) => from)).toEqual([0, 1, 2]);
  });

  it('reads notes, rests, hits and bar lines', () => {
    const track = new Track({
      bpm: 60,
      voices: [{ wave: 'sine', volume: 0.5, score: 'A4:1 -:1 | x:2' }],
    });

    expect(track.length).toBe(4);
    expect(track.layers()).toEqual([
      {
        from: 0,
        tones: [
          { at: 0, length: 0.85, frequency: 440, wave: 'sine', volume: 0.5 },
          { at: 2, length: 0.04, frequency: 0, wave: 'noise', volume: 0.5 },
        ],
      },
    ]);
  });
});
