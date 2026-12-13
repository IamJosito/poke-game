import { bars, repeat, Score } from '../track';

/**
 * Glad but fierce, for throwing Poké Balls. A streak of good throws brings in more voices, and a
 * longer one all of them
 */
export const ballThrow: Score = {
  bpm: 160,
  voices: [
    {
      wave: 'square',
      volume: 0.11,
      score:
        'D5:0.5 F#5:0.5 A5:1 F#5:0.5 A5:0.5 D6:1 | C6:0.5 G5:0.5 E5:1 G5:0.5 C6:0.5 E6:1 | ' +
        'D6:1 B5:0.5 G5:0.5 B5:1 D6:1 | A5:1.5 F#5:0.5 D5:1 -:0.5 A5:0.5 | ' +
        'D6:0.5 D6:0.5 A5:1 F#5:0.5 A5:0.5 D6:1 | E6:1 C6:0.5 G5:0.5 C6:1 E6:1 | ' +
        'G6:1 F#6:0.5 E6:0.5 D6:1 B5:1 | C#6:1 E6:1 A5:1 -:0.5 A5:0.5',
    },
    {
      wave: 'sawtooth',
      volume: 0.09,
      score: bars(
        [
          'D2:0.5 D3:0.5',
          'C2:0.5 C3:0.5',
          'G2:0.5 G3:0.5',
          'D2:0.5 D3:0.5',
          'D2:0.5 D3:0.5',
          'C2:0.5 C3:0.5',
          'G2:0.5 G3:0.5',
          'A2:0.5 A3:0.5',
        ],
        4,
      ),
    },
    { wave: 'noise', volume: 0.045, score: repeat('x:0.5 x:0.5 x:0.25 x:0.25 x:0.5', 16) },
    // From a streak of three: a second melody over long notes, and faster cymbals
    {
      from: 1,
      wave: 'triangle',
      volume: 0.22,
      score:
        'F#5:2 A5:2 | E5:2 G5:2 | G5:2 B5:2 | F#5:2 A5:2 | ' +
        'F#5:2 A5:2 | G5:2 C6:2 | B5:2 D6:2 | A5:2 C#6:2',
    },
    { from: 1, wave: 'noise', volume: 0.035, score: repeat('-:0.25 x:0.25', 64) },
    // From a streak of five: the brass of a fanfare and a drum on every beat
    {
      from: 2,
      wave: 'sawtooth',
      volume: 0.08,
      score:
        'D5:0.5 -:0.25 D5:0.25 D5:1 A5:2 | C5:0.5 -:0.25 C5:0.25 C5:1 G5:2 | ' +
        'G5:0.5 -:0.25 G5:0.25 G5:1 D6:2 | A5:0.5 -:0.25 A5:0.25 A5:1 F#5:2 | ' +
        'D5:0.5 -:0.25 D5:0.25 D5:1 A5:2 | E5:0.5 -:0.25 E5:0.25 E5:1 C6:2 | ' +
        'G5:0.5 -:0.25 G5:0.25 G5:1 D6:2 | A5:0.5 -:0.25 A5:0.25 C#6:1 E6:2',
    },
    {
      from: 2,
      wave: 'sine',
      volume: 0.4,
      score: bars(
        ['D2:0.5', 'C2:0.5', 'G2:0.5', 'D2:0.5', 'D2:0.5', 'C2:0.5', 'G2:0.5', 'A2:0.5'].map(
          (note) => `${note} -:0.5`,
        ),
        4,
      ),
    },
  ],
};
