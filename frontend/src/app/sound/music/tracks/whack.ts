import { bars, repeat, Score } from '../track';

/** Fast and silly, like a machine for whacking moles at the fair */
export const whack: Score = {
  bpm: 172,
  voices: [
    {
      wave: 'square',
      volume: 0.11,
      score:
        'C5:0.5 E5:0.5 G5:0.5 C6:0.5 G5:0.5 E5:0.5 C5:1 | ' +
        'C6:0.5 -:0.5 C6:0.5 -:0.5 B5:0.5 A5:0.5 G5:1 | ' +
        'F5:0.5 A5:0.5 C6:0.5 F6:0.5 C6:0.5 A5:0.5 F5:1 | ' +
        'G5:0.5 B5:0.5 D6:0.5 G6:0.5 -:1 G5:1 | E6:0.5 D6:0.5 C6:0.5 G5:0.5 E5:0.5 G5:0.5 C6:1 | ' +
        'A5:0.5 -:0.5 E5:0.5 -:0.5 A5:0.5 C6:0.5 E6:1 | ' +
        'F6:0.5 E6:0.5 D6:0.5 C6:0.5 B5:0.5 A5:0.5 G5:0.5 F5:0.5 | C5:0.5 G5:0.5 C6:1 -:2',
    },
    {
      wave: 'triangle',
      volume: 0.3,
      score: bars(
        [
          'C3:0.5 G3:0.5',
          'C3:0.5 G3:0.5',
          'F2:0.5 C3:0.5',
          'G2:0.5 D3:0.5',
          'C3:0.5 G3:0.5',
          'A2:0.5 E3:0.5',
          'F2:0.5 G2:0.5',
          'C3:0.5 G3:0.5',
        ],
        4,
      ),
    },
    // Springs popping up
    { wave: 'sine', volume: 0.12, score: repeat('-:1.5 C4:0.25 C5:0.25 -:2', 8) },
    // Bonks of the mallet
    { wave: 'noise', volume: 0.06, score: repeat('x:1 x:0.5 x:0.5 x:1 x:1', 8) },
    // A streak going: the drums fill the off beats
    { from: 1, wave: 'noise', volume: 0.035, score: repeat('-:0.5 x:0.5', 32) },
    // A long streak: a whistle high up
    {
      from: 2,
      wave: 'square',
      volume: 0.035,
      score: bars(
        [
          'G6:0.5 E6:0.5',
          'G6:0.5 E6:0.5',
          'A6:0.5 F6:0.5',
          'G6:0.5 D6:0.5',
          'G6:0.5 E6:0.5',
          'A6:0.5 E6:0.5',
          'A6:0.5 G6:0.5',
          'G6:0.5 C6:0.5',
        ],
        4,
      ),
    },
  ],
};
