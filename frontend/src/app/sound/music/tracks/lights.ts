import { bars, repeat, Score } from '../track';

/** A puzzle to think over, in the manner of Professor Layton: minor, plucked and curious */
export const lights: Score = {
  bpm: 100,
  voices: [
    {
      wave: 'triangle',
      volume: 0.24,
      score:
        'E5:0.5 G5:0.5 B5:1 A#5:0.5 B5:0.5 G5:1 | A5:0.5 G5:0.5 E5:1 C5:1 E5:1 | ' +
        'F#5:0.5 G5:0.5 A5:1 D#5:1 F#5:1 | G5:1 F#5:0.5 E5:0.5 B4:2 | ' +
        'E5:0.5 G5:0.5 B5:1 C6:0.5 B5:0.5 E6:1 | D6:0.5 C6:0.5 A5:1 E5:1 A5:1 | ' +
        'G5:1 E5:1 F#5:1 D#5:1 | E5:3 -:1',
    },
    // Plucked bass
    {
      wave: 'sine',
      volume: 0.35,
      score: bars(
        [
          'E3:0.5 -:0.5 B2:0.5 -:0.5',
          'A2:0.5 -:0.5 E3:0.5 -:0.5',
          'B2:0.5 -:0.5 F#3:0.5 -:0.5',
          'E3:0.5 -:0.5 B2:0.5 -:0.5',
          'E3:0.5 -:0.5 B2:0.5 -:0.5',
          'A2:0.5 -:0.5 E3:0.5 -:0.5',
          'C3:0.5 -:0.5 B2:0.5 -:0.5',
          'E3:0.5 -:0.5 B2:0.5 -:0.5',
        ],
        2,
      ),
    },
    {
      wave: 'square',
      volume: 0.035,
      score: bars(
        [
          '-:0.5 G4:0.25 -:0.25',
          '-:0.5 C5:0.25 -:0.25',
          '-:0.5 A4:0.25 -:0.25',
          '-:0.5 G4:0.25 -:0.25',
          '-:0.5 G4:0.25 -:0.25',
          '-:0.5 C5:0.25 -:0.25',
          '-:0.5 A4:0.25 -:0.25',
          '-:0.5 G4:0.25 -:0.25',
        ],
        4,
      ),
    },
    // The ticking of a clock
    { wave: 'noise', volume: 0.02, score: repeat('x:1', 32) },
    // A streak going: the clock ticks twice as fast
    { from: 1, wave: 'noise', volume: 0.02, score: repeat('-:0.5 x:0.5', 32) },
    // A long streak: a high pluck answers the melody
    {
      from: 2,
      wave: 'square',
      volume: 0.03,
      score: bars(
        [
          'E6:0.5 B5:0.5',
          'E6:0.5 C6:0.5',
          'F#6:0.5 B5:0.5',
          'E6:0.5 B5:0.5',
          'E6:0.5 B5:0.5',
          'E6:0.5 A5:0.5',
          'E6:0.5 D#6:0.5',
          'E6:0.5 B5:0.5',
        ],
        4,
      ),
    },
  ],
};
